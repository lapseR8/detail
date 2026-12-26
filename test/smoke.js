// Drives the real window end to end against a throwaway data folder.
// Usage: npm run smoke [-- /folder/for/screenshots]
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..');
const outDir = process.argv.slice(2).find(a => path.isAbsolute(a) && fs.existsSync(a) && fs.statSync(a).isDirectory() && a !== root);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'detail-smoke-'));
app.setPath('userData', tmp);
const PACK = require('../vertical/pack.js');
const errors = [];
setTimeout(() => { console.error('TIMEOUT'); app.exit(2); }, 50000).unref();
process.on('unhandledRejection', e => { console.error('FAIL ' + PACK.id + ': ' + (e && e.stack || e)); app.exit(1); });
app.on('web-contents-created', (e, wc) => {
  wc.on('console-message', d => { if (d.level === 'error') errors.push(d.message); });
  wc.on('will-prevent-unload', ev => ev.preventDefault());
});
require('../main.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
app.whenReady().then(async () => {
  while (!BrowserWindow.getAllWindows().length) await wait(50);
  const win = BrowserWindow.getAllWindows()[0], wc = win.webContents;
  if (wc.isLoading()) await new Promise(r => wc.once('did-finish-load', r));
  await wait(300);
  const js = async code => { try { return await wc.executeJavaScript('(async()=>{' + code + '})()'); } catch (e) { throw new Error('in page: ' + code.slice(0, 90) + ' -> ' + e.message); } };
  const shot = async n => { if (outDir) { await wait(350); fs.writeFileSync(path.join(outDir, PACK.id + '-' + n + '.png'), (await wc.capturePage()).toPNG()); } };
  const ok = (v, m) => { if (!v) throw new Error(m); };
  await js('window.alert=m=>{(window.__alerts=window.__alerts||[]).push(m)};window.confirm=()=>true;window.print=()=>{window.__printed=(window.__printed||0)+1};');
  if (!PACK.family) {
    ok(await js('return !document.body.classList.contains("family") && !window.DetailFamily && !!document.getElementById("mode-team-btn").offsetParent'), 'plain Detail must be unchanged');
    await js('document.getElementById("mode-team-btn").click();document.getElementById("team-add-person").click();'); await shot('week');
  } else {
    await js('window.t=window.__detailFamilyTest;t.loadSample();'); await wait(150);
    const n = await js('return t.api.S().weeks[t.api.week()].shifts.length');
    ok(n === PACK.sample.shifts.length, 'sample placed ' + n + ' of ' + PACK.sample.shifts.length);
    console.log(PACK.id + ' sample checks: ' + JSON.stringify(await js('return t.issues().map(i=>i.day+" "+i.msg)')));
    await shot('week');
    await js('document.querySelectorAll(".team-day-header")[1].click();'); await wait(100);
    await js('document.querySelector(".team-shift").click();'); await wait(100);
    ok(await js('return document.querySelectorAll("#team-pop-extra label").length>=1'), 'popover fields'); await shot('day');
    await js('[...document.querySelectorAll("#team-pop-extra button")].find(b=>b.textContent==="Who can cover?").click()');
    ok(await js('return document.querySelectorAll(".fam-cover button").length>0'), 'cover list');
    await js('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
    await js('t.profile(t.api.S().people[0])'); ok(await js('return !!document.querySelector("#fam-modal.open .fam-form")'), 'profile'); await shot('profile'); await js('t.close()');
    if (PACK.areas) { await js('t.editAreas()'); await shot('areas'); await js('t.close()'); }
    if (PACK.ratio) { await js('t.board(1)'); await shot('board'); await js('t.close()'); }
    for (const f of ['editRules', 'hours', 'requests', 'publish']) { await js('await t.' + f + '()'); ok(await js('return !!document.querySelector("#fam-modal.open")'), f); if (f === 'editRules') await shot('rules'); await js('t.close()'); }
    const tools = await js('return (window.DETAIL_EXTRAS.tools||[]).map(x=>x.label)');
    for (let i = 0; i < tools.length; i++) { await js('window.DETAIL_EXTRAS.tools[' + i + '].run(t.api)'); ok(await js('return !!document.querySelector("#fam-modal.open")||!!window.__printed'), tools[i]); await shot('tool' + (i + 1)); await js('t.close();document.body.classList.remove("fam-printing")'); }
    await js('t.printWeek()'); ok(await js('return window.__printed>0 && document.querySelectorAll("#fam-print tr").length>1'), 'print');
    const pdf = await wc.printToPDF({ landscape: true }); ok(pdf.length > 3000, 'pdf'); if (outDir) fs.writeFileSync(path.join(outDir, PACK.id + '-week.pdf'), pdf);
    await js('document.body.classList.remove("fam-printing")');
    const snap = await js('return t.snapshot(1)'); ok(snap.shifts.length === n && snap.org.id, 'snapshot');
    if (outDir) fs.writeFileSync(path.join(outDir, PACK.id + '-publish.json'), JSON.stringify(snap, null, 2));
    const got = await js('const s=t.api.S();let r;t.api.update(x=>{r=DetailPublish.ingest(x,{format:"detail.requests",formatVersion:1,orgId:x.orgId,personId:x.people[0].id,requests:[{id:"smoke-001",type:"timeOff",from:"2030-01-01",to:"2030-01-02",createdAt:"2026-01-01T00:00:00Z",note:"<img src=x onerror=alert(1)>"}]})});await t.requests();return [r.added,document.querySelectorAll("#fam-modal img").length,document.querySelectorAll("#fam-modal tbody tr").length]');
    ok(got[0] === 1 && got[1] === 0 && got[2] === 1, 'request ingest and escaping'); await shot('requests');
    await js('[...document.querySelectorAll("#fam-modal button")].find(b=>b.textContent==="Approve").click()'); await wait(200);
    ok(await js('return t.api.S().people[0].timeOff.some(x=>x.from==="2030-01-01")'), 'approve'); await js('t.close()');
    ok((await js('return (await syncAPI.status()).configured')) === false, 'server off by default');
    ok((await js('return (await syncAPI.publish(t.snapshot(2))).code')) === 'not-configured', 'publish without a server');
    await wait(500);
    const disk = JSON.parse(fs.readFileSync(path.join(tmp, 'detail-team-data.json'), 'utf8')); ok(disk.people.length === PACK.sample.people.length && disk.orgId, 'saved to disk');
    const reloaded = new Promise(r => wc.once('did-finish-load', r)); wc.reload(); await reloaded; await wait(400);
    ok(await js('return window.__detailTeam.state.people.length') === PACK.sample.people.length, 'survives restart');
  }
  ok(!errors.length, 'console errors: ' + errors.join(' | '));
  console.log('PASS ' + PACK.id); app.exit(0);
}).catch(e => { console.error('FAIL ' + PACK.id + ': ' + e.message); app.exit(1); });
app.on('quit', () => fs.rmSync(tmp, { recursive: true, force: true }));
