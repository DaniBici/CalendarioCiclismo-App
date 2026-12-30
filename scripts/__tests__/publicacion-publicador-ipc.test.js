import { EventEmitter } from 'node:events';
import { fork } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { Publicador } from '../../tools/publicacion/publicador.mjs';

describe('Publicador.pintar — protección de canal IPC', () => {
  it('resuelve limpiamente sin dejar pendientes cuando no hay trabajador disponible', async () => {
    const publicador = new Publicador({ salida: '/tmp/cc-test-publicador-ipc', activos: {} });

    const resultado = await publicador.pintar('es', [{ slug: 'prueba' }]);

    expect(resultado.salida).toEqual([]);
    expect(resultado.errores).toHaveLength(1);
    expect(publicador.pendientes.size).toBe(0);
  });

  it('no dispara Unhandled error (ERR_IPC_CHANNEL_CLOSED) si el canal IPC ya está cerrado', async () => {
    const publicador = new Publicador({ salida: '/tmp/cc-test-publicador-ipc', activos: {} });
    const hijo = fork(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { silent: true });
    try {
      hijo.disconnect();
      publicador.trabajadores.es = hijo;

      const resultado = await publicador.pintar('es', [{ slug: 'prueba' }]);

      expect(resultado.salida).toEqual([]);
      expect(resultado.errores).toHaveLength(1);
      expect(publicador.pendientes.size).toBe(0);
    } finally {
      hijo.kill();
    }
  });

  it('captura el error en el callback de hijo.send y limpia this.pendientes', async () => {
    const publicador = new Publicador({ salida: '/tmp/cc-test-publicador-ipc', activos: {} });
    const hijo = Object.assign(new EventEmitter(), {
      connected: true,
      send(_mensaje, callback) {
        queueMicrotask(() => {
          const error = Object.assign(new Error('Channel closed'), { code: 'ERR_IPC_CHANNEL_CLOSED' });
          if (typeof callback === 'function') callback(error);
          else hijo.emit('error', error);
        });
        return false;
      },
    });
    publicador.trabajadores.es = hijo;

    const resultado = await publicador.pintar('es', [{ slug: 'prueba' }]);

    expect(resultado.salida).toEqual([]);
    expect(resultado.errores).toEqual(['Trabajador es: Channel closed']);
    expect(publicador.pendientes.size).toBe(0);
  });

  it('al cerrar() retira los trabajadores de this.trabajadores para evitar envíos durante el relevo', () => {
    const publicador = new Publicador({ salida: '/tmp/cc-test-publicador-ipc', activos: {} });
    let matados = 0;
    const hijo = Object.assign(new EventEmitter(), { connected: true, kill() { matados++; } });
    publicador.trabajadores.es = hijo;

    publicador.cerrar();

    expect(matados).toBe(1);
    expect(publicador.trabajadores.es).toBeUndefined();
    expect(publicador.cerrados.has(hijo)).toBe(true);
  });
});
