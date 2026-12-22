import { cleanCode } from './game/net';
import { Game } from './game/game';
import { UI } from './ui/ui';

const boot = async () => {
  let ui: UI | undefined;
  try {
    const canvas = document.getElementById('view') as HTMLCanvasElement; const probe = document.createElement('canvas').getContext('webgl2'); if (!probe) throw new Error('webgl2'); probe.getExtension('WEBGL_lose_context')?.loseContext();
    const G = new Game(canvas); ui = new UI(G); G.ui = ui; (window as any).altavia = G; const real = G.setScreen.bind(G); let first = true; G.setScreen = s => { if (first) { first = false; ui!.ready(); } real(s); }; addEventListener('resize', () => { if (G.screen !== 'load') G.resize(); });
    await G.load((f, t) => ui!.progress(f, t)); const join = new URLSearchParams(location.search).get('join'); if (join) { const u = new URL(location.href); u.searchParams.delete('join'); history.replaceState(null, '', u); ui.friend(cleanCode(join)); }
  } catch (e) { console.error(e); const m = String((e as Error)?.message); if (ui) ui.fail(m.includes('fetch') ? 'Some of the road did not download. Check your connection and try again.' : 'The game could not start on this device. Update your browser, or close other tabs and try again.'); else { document.getElementById('fade')?.classList.remove('on'); document.getElementById('ui')!.innerHTML = '<div style="padding:40px;max-width:46ch"><h2>ALTAVIA cannot start here</h2><p style="margin-top:12px">This browser does not offer WebGL 2. Use a current version of Chrome, Edge, Firefox or Safari, and check that hardware acceleration is on.</p></div>'; } }
};
void boot();
