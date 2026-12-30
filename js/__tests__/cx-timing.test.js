import {describe,it,expect} from 'vitest';
import {CX_DURATION_RULE_VERSION,cxCategoryTiming} from '../cx/timing.js';
import {cxCardFocusState,cxCardCategoryCellModel,cxAgendaCardHtml} from '../cx-agenda-html.js';

const start='2027-01-30T14:00:00Z';
const category=(code,extra={})=>({category:code,startTimeUtc:start,durationFormat:'individual',durationRuleVersion:CX_DURATION_RULE_VERSION,resultsStatus:'pending',...extra});

describe('duración UCI y estados de mangas CX',()=>{
  it('pasa de programada a en directo y a finalizada estimada en los límites de la duración',()=>{
    const c=category('WE'),end=Date.parse(start)+50*60000;
    expect(cxCategoryTiming({},c,Date.parse(start)-1).temporalState).toBe('scheduled');
    expect(cxCategoryTiming({},c,start).temporalState).toBe('live');
    expect(cxCategoryTiming({},c,end-1).temporalState).toBe('live');
    const finished=cxCategoryTiming({},c,end);
    expect(finished.temporalState).toBe('estimated_finished');
    expect(finished.estimatedEndTimeUtc).toBe(new Date(end).toISOString());
    expect(finished.resultsStatus).toBe('pending');
    expect(c.resultsStatus).toBe('pending');
  });
  it('exige formato, versión y salida, sin inferir agrupaciones ni fabricar horarios',()=>{
    for(const extra of [{startTimeUtc:null},{durationFormat:null},{durationRuleVersion:null},{durationRuleVersion:undefined},{durationRuleVersion:'2027-07-01'}]) {
      const timing=cxCategoryTiming({},category('WE',extra),start);
      expect(timing.temporalState).toBe('unknown');expect(timing.estimatedEndTimeUtc).toBeNull();
    }
    expect(cxCategoryTiming({},category('WE',{durationFormat:'WE_WJ'}),start).durationMinutes).toBe(45);
    expect(cxCategoryTiming({},category('WJ',{durationFormat:'WE_WJ'}),start).durationMinutes).toBe(45);
    expect(cxCategoryTiming({},category('MU',{durationFormat:'WE_WJ'}),start).temporalState).toBe('unknown');
    expect(cxCategoryTiming({},category('MU',{durationFormat:'WITH_ELITE'}),start).durationMinutes).toBe(60);
    expect(cxCategoryTiming({},category('WU',{durationFormat:'WITH_ELITE'}),start).durationMinutes).toBe(50);
    for(const name of ['ME','WE','MJ','WJ'])expect(cxCategoryTiming({},category(name,{durationFormat:'WITH_ELITE'}),start).temporalState).toBe('unknown');
    const race={cx_race_categories:[category('WE'),category('WJ')]};
    expect(cxCategoryTiming(race,race.cx_race_categories[0],start).durationMinutes).toBe(50);
    expect(race.cx_race_categories).toHaveLength(2);
  });
  it('usa minutos transcurridos UTC al cruzar un cambio horario',()=>{
    const timing=cxCategoryTiming({},category('ME',{startTimeUtc:'2026-10-25T00:30:00Z'}),'2026-10-25T01:30:00Z');
    expect(timing.estimatedEndTimeUtc).toBe('2026-10-25T01:30:00.000Z');
    expect(timing.temporalState).toBe('estimated_finished');
  });
});

describe('foco de estado y celda compacta en Hoy CX',()=>{
  const race={
    id:'cx-diegem',slug:'diegem-2026',name:'Diegem',dateKey:'2026-12-30',
    cx_race_categories:[
      category('MJ',{dateKey:'2026-12-30',startTimeUtc:'2026-12-30T16:00:00Z'}),
      category('WE',{dateKey:'2026-12-30',startTimeUtc:'2026-12-30T17:30:00Z'}),
      category('ME',{dateKey:'2026-12-30',startTimeUtc:'2026-12-30T19:00:00Z'}),
    ],
  };

  it('destaca únicamente la manga en marcha del día actual (nunca futuras ni otros días)',()=>{
    const cats=race.cx_race_categories;
    // Día futuro o pasado: nunca resalta nada.
    expect(cxCardFocusState(race,'2027-01-01',cats,{at:'2026-12-30T10:00:00Z',todayKey:'2026-12-30'})).toEqual({live:new Set()});
    expect(cxCardFocusState(race,'2026-12-27',cats,{at:'2026-12-30T10:00:00Z',todayKey:'2026-12-30'})).toEqual({live:new Set()});
    // Antes de la primera salida de hoy: ninguna manga resaltada.
    expect(cxCardFocusState(race,'2026-12-30',cats,{at:'2026-12-30T15:00:00Z',todayKey:'2026-12-30'})).toEqual({live:new Set()});
    // Durante MJ (16:00–16:40 UTC): directo = MJ.
    const liveState=cxCardFocusState(race,'2026-12-30',cats,{at:'2026-12-30T16:15:00Z',todayKey:'2026-12-30'});
    expect([...liveState.live]).toEqual(['MJ']);
    // Entre MJ y WE (ninguna en marcha): ninguna resaltada.
    expect(cxCardFocusState(race,'2026-12-30',cats,{at:'2026-12-30T17:00:00Z',todayKey:'2026-12-30'})).toEqual({live:new Set()});
  });

  it('pinta cada categoría como una columna con un único enlace (sigla + hora o trofeo)',()=>{
    const doneCat=category('ME',{dateKey:'2026-12-30',resultsStatus:'official'});
    const doneCell=cxCardCategoryCellModel(race,doneCat,{open:true,focus:{live:new Set(['ME'])},at:'2026-12-30T21:00:00Z'});
    expect(doneCell.className).toContain('cx-category-cell--done');
    expect(doneCell.className).not.toContain('cx-category-cell--focus');
    expect(doneCell.html.match(/<a /g)).toHaveLength(1);
    expect(doneCell.html).toContain('class="cx-category-link"');
    expect(doneCell.html).toContain('<span class="cx-category-box">ME</span>');
    expect(doneCell.html).not.toContain('cx-category-hour');

    const liveJunior=cxCardCategoryCellModel(race,race.cx_race_categories[0],{open:true,focus:{live:new Set(['MJ'])},at:'2026-12-30T16:15:00Z'});
    expect(liveJunior.className).toContain('cx-category-cell--focus');
    expect(liveJunior.className).toContain('cx-category-cell--live');
    expect(liveJunior.html.match(/<a /g)).toHaveLength(1);
    expect(liveJunior.html).toContain('class="cx-category-hour"');

    const upcomingJunior=cxCardCategoryCellModel(race,race.cx_race_categories[0],{open:true,focus:{live:new Set()},at:'2026-12-30T15:00:00Z'});
    expect(upcomingJunior.className).not.toContain('cx-category-cell--focus');

    const placeholder=cxCardCategoryCellModel(race,race.cx_race_categories[1],{open:false,at:'2026-12-30T15:00:00Z'});
    expect(placeholder.html).not.toContain('<a ');
    expect(placeholder.className).not.toContain('cx-category-cell--focus');
  });

  it('usa la misma tira tipográfica sin horarios en carreras placeholder y abiertas sin hora',()=>{
    const placeholderRace={
      id:'cx-armee',slug:'gp-armee-2027',name:'Grand-Prix de l\'Armée',seasonKey:'2026-27',dateKey:'2027-01-16',class:'C2',countryCode:'lu',
      cx_race_categories:[
        {category:'ME',dateKey:'2027-01-16',startTimeUtc:null,resultsStatus:'pending'},
        {category:'WE',dateKey:'2027-01-16',startTimeUtc:null,resultsStatus:'pending'},
        {category:'MJ',dateKey:'2027-01-16',startTimeUtc:null,resultsStatus:'pending'},
        {category:'WJ',dateKey:'2027-01-16',startTimeUtc:null,resultsStatus:'pending'},
      ],
    };
    const html=cxAgendaCardHtml(placeholderRace,'2027-01-16',{dynamic:true});
    expect(html).toContain('class="race-card__meta cx-category-times"');
    expect(html).not.toContain('cx-category-times--badges');
    expect(html).not.toContain('cx-category-badge');
    expect(html).not.toContain('cx-category-state');
    expect(html).toContain('<span class="cx-category-box">ME</span>');
    expect(html).toContain('<span class="cx-category-box">WJ</span>');
    expect(html.match(/class="cx-category-cell"/g)).toHaveLength(4);
    expect(html).not.toContain('<a class="cx-category-link"');

    const openNoSchedule={...placeholderRace,assets:[{type:'technicalGuide',url:'https://example.com/guide.pdf'}]};
    const openHtml=cxAgendaCardHtml(openNoSchedule,'2027-01-16',{dynamic:true});
    expect(openHtml).toContain('class="race-card__meta cx-category-times"');
    expect(openHtml).not.toContain('cx-category-badge');
    expect(openHtml).not.toContain('cx-category-state');
    expect(openHtml.match(/<a class="cx-category-link"/g)).toHaveLength(4);
  });
});
