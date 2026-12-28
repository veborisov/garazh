/* Собран tools/sw.js, руками не править. Страница — сначала из сети, остальное — из кэша своей версии. */
const C = 'atm-0.84';
const FILES = ["./","engine.js?v=0.84","gfx.js?v=0.84","sfx.js?v=0.84","ui.js?v=0.84","manifest.webmanifest","img/app192.png","img/app512.png","img/app512m.png","img/icon.png","img/logo.png","art/akron.png","art/award.png","art/bld_brick.png","art/bld_factory.png","art/bld_house.png","art/bld_light.png","art/bld_port.png","art/bld_tower.png","art/capital.png","art/cl_bank.png","art/cl_bowling.png","art/cl_clinic.png","art/cl_diner.png","art/cl_gas.png","art/cl_hospital.png","art/cl_mall.png","art/cl_office.png","art/cl_park.png","art/cl_pharmacy.png","art/cl_post.png","art/cl_shop.png","art/cl_truck.png","art/course.png","art/cup_hall.png","art/cup_win.png","art/desk.png","art/end_lose.png","art/end_win.png","art/ev_bday.png","art/ev_defer.png","art/ev_dinner.png","art/ev_fair.png","art/ev_fine.png","art/ev_latte.png","art/ev_lock.png","art/ev_mice.png","art/ev_moonlight.png","art/ev_night.png","art/ev_oldatm.png","art/ev_oldpc.png","art/ev_paper.png","art/ev_plug.png","art/ev_poach.png","art/ev_printer.png","art/ev_relocate.png","art/ev_review.png","art/ev_school.png","art/ev_sick.png","art/ev_snow.png","art/ev_squabble.png","art/ev_storm.png","art/ev_update.png","art/ev_used.png","art/ev_van.png","art/hands.png","art/hire.png","art/hot_fair.png","art/hot_match.png","art/hot_sale.png","art/hot_weekend.png","art/lead.png","art/night_duty.png","art/office0.png","art/office1.png","art/office2.png","art/order.png","art/rival.png","art/rooms0.png","art/rooms1.png","art/rooms2.png","art/school_own.png","art/start_tall.png","art/start_wide.png","art/store.png","art/tale_band.png","art/tale_college.png","art/tale_dog.png","art/tale_house.png","art/tale_run.png","art/tale_teacher.png","art/team.png","art/van_buy.png","art/week.png","art/wx_day.png","art/wx_fall.png","art/wx_leaf_tile.png","art/wx_rain.png","art/wx_rain_tile.png","art/wx_snow.png","art/wx_snow_tile.png"];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('atm-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const net = async r => { const a = await fetch(r); if (a.ok) { const c = await caches.open(C); await c.put(r, a.clone()); } return a; };
const own = (r, o) => caches.open(C).then(c => c.match(r, o));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (r.mode === 'navigate') {   // свежая страница, но при плохой связи не ждём дольше 4 секунд
    const live = fetch(u.href, { cache: 'no-cache' }).then(async a => { if (a.ok) await (await caches.open(C)).put('./', a.clone()); return a; });
    const kept = new Promise(ok => setTimeout(ok, 4000)).then(() => own('./')).then(a => a || live);
    e.respondWith(Promise.race([live, kept]).catch(() => own('./').then(a => a || Response.error())));
    e.waitUntil(live.catch(() => {}));
    return;
  }
  e.respondWith(own(r).then(a => a || net(r).catch(() => own(r, { ignoreSearch: true }).then(b => b || Response.error()))));
});
