// ─────────────────────────────────────────────────────────────────
//  PDF-APP-BRIDGE — entrega a las apps el PDF generado en una vista web
//  invisible (inscritos-pdf.html, orden-salida-pdf.html), en base64:
//    iOS      window.webkit.messageHandlers.ccStartlistPdf.postMessage(msg)
//    Android  window.CCStartlistPdf.onPdf(fileName, base64) / .onError(message)
//  msg = { type: 'pdf', fileName, base64 } | { type: 'error', message }.
//  El nombre del puente es el del primer PDF (inscritos) y sirve para ambos.
// ─────────────────────────────────────────────────────────────────

function post(message) {
  const ios = window.webkit?.messageHandlers?.ccStartlistPdf;
  if (ios) { ios.postMessage(message); return; }
  const android = window.CCStartlistPdf;
  if (android) {
    if (message.type === 'pdf') android.onPdf(message.fileName, message.base64);
    else android.onError(message.message || 'error');
    return;
  }
  console.log('[pdf-app]', message.type, message.fileName || message.message);
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/** Opción `deliver` de los generadores: manda el documento al puente nativo. */
export async function deliverToApp({ blob, fileName }) {
  post({ type: 'pdf', fileName, base64: await blobToBase64(blob) });
}

/** Ejecuta `run` y comunica al puente cualquier error. */
export function runForApp(run) {
  run().catch(err => post({ type: 'error', message: String(err?.message || err) }));
}
