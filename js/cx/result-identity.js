import {foldLatin} from '../name-fold.js';

// Mismo plegado latino que public.fold_name; conserva letras de otras escrituras.
const nameKey=value=>foldLatin(value).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const tokenKey=value=>nameKey(value).split(' ').filter(Boolean).sort().join(' ');
// otherNames guarda el nombre completo de la fuente (alias separados por comas); coincide
// con los mismos tokens en cualquier orden, como cx_rider_name_matches en la ingesta SQL.
const aliasKeys=rider=>String(rider?.otherNames||'').split(',').map(tokenKey).filter(Boolean);
const riderNameKeys=rider=>[nameKey(`${rider.firstName} ${rider.lastName}`),nameKey(`${rider.lastName} ${rider.firstName}`)];
const matchesAlias=(rider,value)=>{const key=tokenKey(value);return Boolean(key)&&aliasKeys(rider).includes(key);};

// ID UCI de licencia (11 dígitos) → uciProfileId de la ficha: str(int(id[2:9])).
const uciProfileIdOf = value => {
  const id = String(value ?? '').replace(/\s+/g, '');
  const profile = /^\d{11}$/.test(id) ? String(Number(id.slice(2, 9))) : '';
  return profile && profile !== '0' ? profile : null;
};

// ID UCI de licencia completo (11 dígitos); las fichas importadas del ranking UCI lo guardan sin uciProfileId.
const uciLicenseIdOf = value => { const id = String(value ?? '').replace(/\s+/g, ''); return /^\d{11}$/.test(id) ? id : ''; };

export function resolveCxResultIdentity(row, riders) {
  const compatible = rider => (!row.isoCode2 || !rider.nationality || row.isoCode2 === rider.nationality)
    && (!row.birthDate || !rider.birthDate || row.birthDate === rider.birthDate
      // Precisión 'year': la ficha guarda el 1 de enero y admite cualquier fecha de ese año.
      || (rider.birthDatePrecision === 'year' && String(row.birthDate).slice(0, 4) === String(rider.birthDate).slice(0, 4)));
  if (row.globalRiderId) {
    const explicit = riders.find(rider => rider.id === row.globalRiderId);
    if (!explicit || !compatible(explicit)) throw new Error('Ficha explícita ajena al catálogo/género CX o incompatible con país/nacimiento');
    return { id: explicit.id, candidates: [explicit.id], reason: explicit.verified ? 'explicit' : 'explicit_unverified' };
  }
  // El ID UCI identifica a la persona aunque la fuente escriba el nombre en otro orden o con otra grafía.
  const profileId = uciProfileIdOf(row.uciLicenseId); const licenseId = uciLicenseIdOf(row.uciLicenseId);
  if (profileId) {
    const byLicense = riders.filter(rider => rider.verified === true && compatible(rider)
      && (String(rider.uciProfileId ?? '') === profileId || String(rider.uciLicenseId ?? '') === licenseId));
    if (byLicense.length === 1) return { id: byLicense[0].id, candidates: [byLicense[0].id], reason: 'verified_uci_id' };
  }
  const display = nameKey(row.riderDisplay);
  const candidates = riders.filter(rider => rider.verified === true && compatible(rider) && (row.firstName && row.lastName
    ? (nameKey(row.firstName) === nameKey(rider.firstName) && nameKey(row.lastName) === nameKey(rider.lastName))
      || matchesAlias(rider, `${row.firstName} ${row.lastName}`)
    : riderNameKeys(rider).includes(display) || matchesAlias(rider, row.riderDisplay)));
  return { id: candidates.length === 1 ? candidates[0].id : null, candidates: candidates.map(rider => rider.id),
    reason: candidates.length === 1 ? 'verified_name' : candidates.length ? 'ambiguous' : 'unresolved' };
}

// Cronometraje con dorsal y nombre en un solo campo («GRIJALVO MARTINEZ MARCOS»): una fila que la
// resolución normal no enlaza toma la ficha inscrita con ese dorsal en la categoría, aunque la
// importación de inscritos la dejara sin verificar, solo si el nombre coincide (mismo orden o mismos
// tokens que otherNames) y el país, el ID UCI y el año de nacimiento no la contradicen.
export function linkCxRowsByStartlistBib(rows,riders,startlist=[]) {
  for(const row of rows){
    const bib=String(row.bib||'').trim();
    if(row.globalRiderId||!bib)continue;
    const matches=startlist.filter(s=>String(s.bib||'').trim()===bib);
    const rider=matches.length===1&&matches[0].globalRiderId?riders.find(r=>r.id===matches[0].globalRiderId):null;
    if(!rider)continue;
    const license=uciLicenseIdOf(row.uciLicenseId),year=/^\d{4}$/.test(String(row.birthYear||''))?String(row.birthYear):'';
    if(row.isoCode2&&rider.nationality&&row.isoCode2!==rider.nationality)continue;
    if(license&&(rider.uciLicenseId&&String(rider.uciLicenseId)!==license||rider.uciProfileId&&String(rider.uciProfileId)!==uciProfileIdOf(license)))continue;
    if(year&&rider.birthDate&&String(rider.birthDate).slice(0,4)!==year)continue;
    const names=[row.riderDisplay,row.sourceName,row.firstName&&row.lastName?`${row.firstName} ${row.lastName}`:null].filter(Boolean);
    if(!names.some(value=>riderNameKeys(rider).includes(nameKey(value))||matchesAlias(rider,value)))continue;
    if(resolveCxResultIdentity(row,riders).id)continue;
    row.globalRiderId=rider.id;
  }
  return rows;
}

export function resolveCxPanelResultRows(rows,riders,startlist=[]) {
  return rows.map(row=>{
    if(row.globalRiderId)return {...row,globalRiderId:resolveCxResultIdentity(row,riders).id};
    const bib=String(row.bib||'').trim(),matches=bib?startlist.filter(s=>String(s.bib||'').trim()===bib):[];
    const sl=matches.length===1?matches[0]:null,rider=sl?.globalRiderId&&riders.find(r=>r.id===sl.globalRiderId&&r.verified===true);
    const compatible=rider&&(!row.isoCode2||!rider.nationality||row.isoCode2===rider.nationality)
      &&(riderNameKeys(rider).includes(nameKey(row.riderDisplay))||matchesAlias(rider,row.riderDisplay));
    const resolved=compatible?resolveCxResultIdentity({...row,globalRiderId:rider.id},riders):resolveCxResultIdentity(row,riders);
    return {...row,globalRiderId:resolved.id};
  });
}
