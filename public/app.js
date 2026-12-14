const $ = (id) => document.getElementById(id);

const state = { date: null, zones: [], zone: null, places: [], place: null };

const JOURS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const ICONES = { PMR: '♿', 'Électrique': '⚡' };
const dt = (n) => `${Number(n).toFixed(2).replace('.', ',')} DT`;

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== false) node.setAttribute(k, v === true ? '' : v);
  });
  children.forEach((c) => c && node.append(c));
  return node;
}

function toISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dateLongue(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

let toastTimer;
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 4000);
}

async function api(url, options) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Erreur inattendue');
  return data;
}

/* ---------- Récapitulatif ---------- */
function rendreRecap() {
  const zone = state.zones.find((z) => z.id === state.zone);
  $('sum-date').textContent = state.date ? dateLongue(state.date) : '—';
  $('sum-zone').textContent = zone ? zone.nom : '—';
  $('sum-place').textContent = state.place ? `${state.place.code} (${state.place.type})` : '—';
  $('sum-prix').textContent = zone ? dt(zone.tarif_jour) : '—';
  const btn = $('submit-btn');
  btn.disabled = !state.place;
  btn.textContent = state.place ? `Réserver la place ${state.place.code}` : 'Choisissez une place';
}

/* ---------- Dates ---------- */
function construireJours() {
  const box = $('jours');
  const d = new Date();
  for (let i = 0; i < 14; i++) {
    const iso = toISO(d);
    const btn = el('button', {
      type: 'button',
      class: 'day',
      role: 'radio',
      'aria-checked': String(i === 0),
      'aria-label': dateLongue(iso),
      onclick: () => {
        box.querySelectorAll('.day').forEach((b) => b.setAttribute('aria-checked', 'false'));
        btn.setAttribute('aria-checked', 'true');
        state.date = iso;
        chargerPlaces().catch((e) => toast(e.message));
      },
    }, [
      el('small', { text: i === 0 ? 'Auj.' : JOURS[d.getDay()] }),
      el('strong', { text: String(d.getDate()) }),
      el('small', { text: d.toLocaleDateString('fr-FR', { month: 'short' }) }),
    ]);
    box.append(btn);
    d.setDate(d.getDate() + 1);
  }
  state.date = toISO(new Date());
}

/* ---------- Zones & places ---------- */
function rendreZones() {
  const box = $('zones');
  box.innerHTML = '';
  state.zones.forEach((z) => {
    box.append(
      el('button', {
        type: 'button',
        class: 'zone',
        role: 'tab',
        'aria-selected': String(z.id === state.zone),
        onclick: () => {
          state.zone = z.id;
          state.place = null;
          rendreZones();
          rendrePlaces();
        },
      }, [document.createTextNode(z.nom), el('small', { text: `${dt(z.tarif_jour)}/j` })])
    );
  });
}

function rendrePlaces() {
  const box = $('places');
  box.innerHTML = '';
  state.places
    .filter((p) => p.zone_id === state.zone)
    .forEach((p) => {
      box.append(
        el('button', {
          type: 'button',
          class: 'spot',
          role: 'radio',
          'aria-checked': String(state.place?.id === p.id),
          'aria-label': `Place ${p.code}, ${p.type}${p.occupee ? ', occupée' : ''}`,
          disabled: p.occupee,
          onclick: () => {
            state.place = p;
            rendrePlaces();
          },
        }, [el('span', { text: p.code }), ICONES[p.type] ? el('small', { text: ICONES[p.type] }) : null])
      );
    });
  rendreRecap();
}

async function chargerPlaces() {
  state.places = await api(`/api/places?date=${state.date}`);
  // La place choisie a pu être prise entre-temps, ou ne pas exister à cette date
  const encoreLibre = state.place && state.places.find((p) => p.id === state.place.id && !p.occupee);
  state.place = encoreLibre || null;
  rendrePlaces();
}

/* ---------- Réservation ---------- */
const form = $('resa-form');
form.addEventListener('input', (e) => e.target.closest('.field')?.classList.remove('invalid'));

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  let premier = null;
  ['nom', 'immatriculation', 'email'].forEach((id) => {
    const input = $(id);
    const ok = input.checkValidity() && (!input.required || input.value.trim());
    input.closest('.field').classList.toggle('invalid', !ok);
    if (!ok && !premier) premier = input;
  });
  if (premier) {
    toast('Veuillez compléter correctement vos informations.');
    premier.focus();
    return;
  }

  const btn = $('submit-btn');
  btn.disabled = true;
  try {
    const r = await api('/api/reservations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        place_id: state.place.id,
        date: state.date,
        nom: $('nom').value.trim(),
        immatriculation: $('immatriculation').value.trim(),
        email: $('email').value.trim(),
      }),
    });
    $('success-text').textContent = `Place ${r.place} réservée pour le ${dateLongue(r.date)}.`;
    $('success-ref').textContent = `Réservation ${r.reference} · ${dt(r.montant)} à régler sur place`;
    $('success-dialog').showModal();
    form.reset();
    state.place = null;
    await Promise.all([chargerPlaces(), chargerReservations()]);
  } catch (err) {
    toast(err.message);
    chargerPlaces().catch(() => {});
  } finally {
    rendreRecap();
  }
});

$('dialog-close').addEventListener('click', () => $('success-dialog').close());

/* ---------- Dernières réservations ---------- */
async function chargerReservations() {
  const resas = await api('/api/reservations');
  const box = $('resa-list');
  $('resa-count').textContent = resas.length;
  box.innerHTML = '';
  if (!resas.length) {
    box.append(el('div', { class: 'empty-state', text: 'Aucune réservation pour le moment.' }));
    return;
  }
  resas.forEach((r) => {
    box.append(
      el('article', { class: 'resa' }, [
        el('div', { class: 'resa-place', text: r.place }),
        el('div', {}, [
          el('h3', { text: `${r.nom} · ${r.immatriculation}` }),
          el('p', { text: `${dateLongue(r.date)} · ${r.zone}` }),
          el('p', { text: `${r.reference} · ${dt(r.montant)}` }),
        ]),
      ])
    );
  });
}

/* ---------- Instance derrière l'ALB et état de la base ---------- */
async function chargerInfo() {
  try {
    const info = await api('/api/info');
    $('info-instance').textContent = info.instance;
    $('info-db').textContent = info.db;
  } catch {
    $('info-instance').textContent = '?';
    $('info-db').textContent = '?';
  }
}

/* ---------- Démarrage ---------- */
async function demarrer() {
  state.zones = await api('/api/zones');
  state.zone = state.zones[0]?.id ?? null;
  rendreZones();
  await Promise.all([chargerPlaces(), chargerReservations()]);
}

construireJours();
rendreRecap();
chargerInfo();
demarrer().catch((e) => {
  $('places').innerHTML = '';
  $('places').append(el('div', { class: 'empty-state', text: `Impossible de charger le parking : ${e.message}` }));
  toast(`Impossible de charger les données : ${e.message}`);
});
