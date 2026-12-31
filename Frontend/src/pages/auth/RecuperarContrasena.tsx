import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Clock, KeyRound, MailCheck } from 'lucide-react';
import { usuariosApi } from '../../services/usuariosApi';

const MINUTOS_VALIDEZ = 15;
const SEGUNDOS_REENVIO = 60;

const claseCampo =
  'w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-800 focus:border-[#050758] focus:outline-none';
const claseBoton =
  'w-full rounded-xl bg-[#050758] px-5 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-[#090c7a] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed';

const formatearTiempo = (segundos: number) =>
  `${String(Math.floor(segundos / 60)).padStart(2, '0')}:${String(segundos % 60).padStart(2, '0')}`;

export const RecuperarContrasena: React.FC = () => {
  const navigate = useNavigate();
  const [correo, setCorreo] = useState('');
  const [codigo, setCodigo] = useState('');
  const [enviadoEn, setEnviadoEn] = useState<number | null>(null);
  const [ahora, setAhora] = useState(() => Date.now());
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [procesando, setProcesando] = useState(false);

  useEffect(() => {
    if (enviadoEn === null) return;
    const reloj = window.setInterval(() => setAhora(Date.now()), 1000);
    return () => window.clearInterval(reloj);
  }, [enviadoEn]);

  const transcurridos = enviadoEn === null ? 0 : Math.max(0, Math.floor((ahora - enviadoEn) / 1000));
  const restantes = Math.max(0, MINUTOS_VALIDEZ * 60 - transcurridos);
  const esperaReenvio = Math.max(0, SEGUNDOS_REENVIO - transcurridos);

  const enviarCodigo = async () => {
    setError('');
    setAviso('');
    setProcesando(true);
    try {
      await usuariosApi.solicitarRecuperacion(correo.trim());
      const momento = Date.now();
      setEnviadoEn(momento);
      setAhora(momento);
      setCodigo('');
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo solicitar el código.');
      return false;
    } finally {
      setProcesando(false);
    }
  };

  const handleReenviar = async () => {
    if (await enviarCodigo()) setAviso('Solicitamos un código nuevo. El anterior ya no sirve.');
  };

  const handleVerificar = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setAviso('');
    setProcesando(true);
    try {
      const { token } = await usuariosApi.verificarCodigoRecuperacion(correo.trim(), codigo);
      navigate(`/restablecer-contrasena#token=${encodeURIComponent(token)}`, {
        replace: true,
        state: { desdeCodigo: true },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo comprobar el código.');
      setProcesando(false);
    }
  };

  const mensajeError = error && (
    <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-700">
      <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
      {error}
    </div>
  );

  return (
    <main className="min-h-screen bg-[#F8F9FB] flex items-center justify-center px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-gray-200/80 bg-white p-8 shadow-sm">
        <div className="mb-6 flex h-11 w-11 items-center justify-center rounded-xl bg-[#050758]/5">
          {enviadoEn === null
            ? <KeyRound className="h-5 w-5 text-[#050758]" />
            : <MailCheck className="h-5 w-5 text-[#050758]" />}
        </div>

        {enviadoEn === null ? (
          <>
            <h1 className="text-2xl font-bold tracking-tight text-[#050758]">Recupera tu contraseña</h1>
            <p className="mt-2 text-sm text-gray-500">
              Escribe el correo de tu cuenta y te enviaremos un código para elegir una contraseña nueva.
            </p>

            <form
              onSubmit={(event) => { event.preventDefault(); void enviarCodigo(); }}
              className="mt-6 space-y-4"
            >
              <div className="space-y-1">
                <label htmlFor="correo" className="text-xs font-bold text-gray-700">Correo electrónico</label>
                <input
                  id="correo"
                  type="email"
                  required
                  maxLength={150}
                  autoComplete="off"
                  autoFocus
                  placeholder="tu@email.com"
                  value={correo}
                  onChange={(event) => setCorreo(event.target.value)}
                  className={claseCampo}
                />
              </div>
              {mensajeError}

              <button type="submit" disabled={procesando} className={claseBoton}>
                {procesando ? 'Enviando código...' : 'Enviar código'}
              </button>
            </form>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold tracking-tight text-[#050758]">Escribe el código</h1>
            <p className="mt-2 text-sm text-gray-500">
              Si existe una cuenta activa con el correo{' '}
              <strong className="break-all text-gray-700">{correo.trim()}</strong>, en unos segundos
              recibirás un código de 6 dígitos.
            </p>

            <div
              className={`mt-5 flex items-center gap-3 rounded-xl border p-3 text-xs font-bold ${
                restantes > 0
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              <Clock className="h-4 w-4 shrink-0" />
              {restantes > 0 ? (
                <span>
                  El código solo dura {MINUTOS_VALIDEZ} minutos. Vence en{' '}
                  <span className="tabular-nums">{formatearTiempo(restantes)}</span>.
                </span>
              ) : (
                <span>El código venció. Solicita uno nuevo.</span>
              )}
            </div>

            <form onSubmit={handleVerificar} className="mt-5 space-y-4">
              <div className="space-y-1">
                <label htmlFor="codigo" className="text-xs font-bold text-gray-700">Código de verificación</label>
                <input
                  id="codigo"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  pattern="[0-9]{6}"
                  title="Escribe los 6 dígitos del código"
                  value={codigo}
                  onChange={(event) => setCodigo(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  className={`${claseCampo} text-center text-lg font-bold tracking-[0.5em]`}
                />
              </div>

              {aviso && (
                <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-800">
                  {aviso}
                </p>
              )}
              {mensajeError}

              <button
                type="submit"
                disabled={procesando || restantes === 0 || codigo.length !== 6}
                className={claseBoton}
              >
                {procesando ? 'Un momento...' : 'Verificar código'}
              </button>
            </form>

            <div className="mt-5 space-y-2 text-xs text-gray-500">
              <p>¿No te llegó? Revisa la carpeta de correo no deseado y que el correo esté bien escrito.</p>
              <div className="flex flex-wrap justify-between gap-2">
                <button
                  type="button"
                  onClick={() => { setEnviadoEn(null); setError(''); setAviso(''); }}
                  className="font-medium text-[#2B70C9] hover:underline cursor-pointer"
                >
                  Cambiar el correo
                </button>
                <button
                  type="button"
                  disabled={procesando || esperaReenvio > 0}
                  onClick={() => void handleReenviar()}
                  className="font-medium text-[#2B70C9] hover:underline disabled:text-gray-400 disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
                >
                  {esperaReenvio > 0 ? `Enviar otro código en ${esperaReenvio} s` : 'Enviar otro código'}
                </button>
              </div>
            </div>
          </>
        )}

        <Link
          to="/login"
          className="mt-6 flex items-center justify-center gap-1.5 text-xs font-medium text-gray-500 hover:text-[#050758]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Volver a iniciar sesión
        </Link>
      </section>
    </main>
  );
};
