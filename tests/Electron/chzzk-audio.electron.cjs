const { getTestTempRoot } = require('../Helpers/Paths.cjs');
// Deterministic CHZZK-style player state persistence; no network, account or real media.
const { app, BrowserWindow } = require('electron');
const { mkdtempSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
app.setPath(
    'userData',
    mkdtempSync(path.join(getTestTempRoot(), 'kawaikara-chzzk-audio-')),
);
app.disableHardwareAcceleration();
const script = buildSync({
    stdin: {
        resolveDir: path.resolve(__dirname, '../..'),
        loader: 'ts',
        contents: `
  import {CHZZK_AD_SKIPPER_SCRIPT} from './packages/builtin-sites/src/Providers/Chzzk/Inject/PlaybackCompatibility';
  window.skipper=CHZZK_AD_SKIPPER_SCRIPT;`,
    },
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
}).outputFiles[0].text;
const timeout = setTimeout(() => app.exit(1), 20000);
app.whenReady()
    .then(async () => {
        const win = new BrowserWindow({
            show: false,
            webPreferences: { backgroundThrottling: false },
        });
        for (const [initiallyMuted, initialVolume] of [
            [false, 0.37],
            [true, 0.37],
            [false, 0],
        ]) {
            await win.loadURL('data:text/html,<main id="player"></main>');
            await win.webContents.executeJavaScript(script);
            const result = await win.webContents.executeJavaScript(`(async()=>{
      const old=document.createElement('video');document.querySelector('main').append(old);
      old.muted=${initiallyMuted};old.volume=${initialVolume};
      let source='https://tvetamovie.pstatic.net/ad.mp4',time=0,changes=0,saved=old.muted,next;
      Object.defineProperties(old,{currentSrc:{get:()=>source},duration:{get:()=>30},
        currentTime:{get:()=>time,set:value=>{time=value}},ended:{get:()=>false}});
      old.play=async()=>{};
      await new Promise(r=>setTimeout(r,20));
      const openNext=()=>{if(next)return;next=document.createElement('video');next.muted=saved;
        next.volume=${initialVolume};old.replaceWith(next);};
      // Sites may copy the changed audio preference into the next player before
      // the ad observer restores the detached old element.
      old.addEventListener('volumechange',()=>{saved=old.muted;changes++;openNext();});
      (0,eval)(window.skipper);
      await new Promise(r=>setTimeout(r,120));openNext();
      source='blob:content';old.dispatchEvent(new Event('emptied'));
      await new Promise(r=>setTimeout(r,60));
      return {muted:next.muted,volume:next.volume,changes,time};
    })()`);
            assert.equal(
                result.muted,
                initiallyMuted,
                'Ad skipping must not leak temporary mute into the next broadcast',
            );
            assert.equal(result.volume, initialVolume);
            assert.equal(
                result.changes,
                0,
                'Ad skipping must not overwrite user audio preferences',
            );
            assert.ok(result.time >= 10, 'Ad seeking must still run');
        }
        await win.loadURL('data:text/html,<main id="player"></main>');
        await win.webContents.executeJavaScript(script);
        const cycles = await win.webContents.executeJavaScript(`(async()=>{
          const container=document.createElement('div');
          container.setAttribute('data-role','adVideoContainerEl');
          container.append(document.createTextNode('광고'));
          container.getClientRects=()=>[{width:640,height:360}];
          document.querySelector('main').append(container);
          const v=document.createElement('video');container.append(v);
          let time=0,ended=false,plays=0;
          Object.defineProperties(v,{currentSrc:{get:()=> 'blob:reused-player'},
            duration:{get:()=>30},ended:{get:()=>ended},
            currentTime:{get:()=>time,set:value=>{time=value}}});
          v.play=async()=>{plays++};
          (0,eval)(window.skipper);
          await new Promise(r=>setTimeout(r,70));
          const rates=[];
          for(let cycle=0;cycle<2;cycle++){
            container.removeAttribute('data-role');
            v.dispatchEvent(new Event('loadedmetadata'));
            await new Promise(r=>setTimeout(r,70));
            const before=time;
            v.dispatchEvent(new Event('progress'));
            await new Promise(r=>setTimeout(r,70));
            rates.push({rate:v.playbackRate,stable:time===before});
            container.setAttribute('data-role','adVideoContainerEl');
            time=0;v.dispatchEvent(new Event('loadedmetadata'));
            await new Promise(r=>setTimeout(r,70));
            rates.push({rate:v.playbackRate});
          }
          ended=true;v.dispatchEvent(new Event('ended'));
          const before=plays;
          await new Promise(r=>setTimeout(r,70));
          return {rates,rate:v.playbackRate,noRestart:plays===before,muted:v.muted};
        })()`);
        assert.deepEqual(
            cycles.rates,
            [
                { rate: 1, stable: true },
                { rate: 16 },
                { rate: 1, stable: true },
                { rate: 16 },
            ],
            'Repeated ads must release a reused content element and allow the next ad',
        );
        assert.equal(cycles.rate, 1);
        assert.equal(cycles.noRestart, true);
        assert.equal(cycles.muted, false);
        win.destroy();
        clearTimeout(timeout);
        console.log('CHZZK ad audio preservation passed');
        app.exit(0);
    })
    .catch((error) => {
        console.error(error);
        clearTimeout(timeout);
        app.exit(1);
    });
