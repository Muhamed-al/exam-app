const os = require('os');
const path = require('path');
const express = require('express');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 80; // Target Group HTTP 80 (User Data lance npm start en root)
const INSTANCE = os.hostname(); // ex. ip-10-0-3-25.ec2.internal → montre quelle instance répond derrière l'ALB

const estConfiguree = () => !String(db.config().host).startsWith('[');
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

app.use(express.json());
app.use((req, res, next) => {
  res.set('X-Served-By', INSTANCE);
  next();
});
// Health check du Target Group sur « / » : la page statique répond 200 même sans base
app.use(express.static(path.join(__dirname, 'public')));

// Instance qui répond et état de la connexion à la base
app.get('/api/info', async (req, res) => {
  let etat = 'non configurée';
  if (estConfiguree()) {
    try {
      await db.query('SELECT 1');
      etat = 'connectée';
    } catch (err) {
      etat = `erreur (${err.code || err.message})`;
    }
  }
  res.json({ instance: INSTANCE, db: etat, db_host: db.config().host });
});

function today() {
  return new Date().toISOString().slice(0, 10);
}

// Zones du parking
app.get('/api/zones', async (req, res, next) => {
  try {
    const [rows] = await db.query('SELECT id, code, nom, tarif_jour FROM zones ORDER BY code');
    res.json(rows.map((z) => ({ ...z, tarif_jour: Number(z.tarif_jour) })));
  } catch (err) {
    next(err);
  }
});

// Places avec leur disponibilité pour une date
app.get('/api/places', async (req, res, next) => {
  try {
    const { date } = req.query;
    if (!DATE_RE.test(date || '')) {
      return res.status(400).json({ error: 'Paramètre date invalide (format AAAA-MM-JJ).' });
    }
    const [rows] = await db.query(
      `SELECT p.id, p.code, p.type, p.zone_id, (r.id IS NOT NULL) AS occupee
       FROM places p LEFT JOIN reservations r ON r.place_id = p.id AND r.date = ?
       ORDER BY p.zone_id, p.id`,
      [date]
    );
    res.json(rows.map((p) => ({ ...p, occupee: Boolean(p.occupee) })));
  } catch (err) {
    next(err);
  }
});

function reference(id) {
  return `SP-${String(id).padStart(6, '0')}`;
}

// Dernières réservations
app.get('/api/reservations', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT r.id, r.nom, r.immatriculation, r.date, r.montant, p.code AS place, p.type, z.nom AS zone
       FROM reservations r
       JOIN places p ON p.id = r.place_id
       JOIN zones z ON z.id = p.zone_id
       ORDER BY r.id DESC
       LIMIT 12`
    );
    res.json(rows.map((r) => ({ ...r, montant: Number(r.montant), reference: reference(r.id) })));
  } catch (err) {
    next(err);
  }
});

// Réserver une place pour une journée
app.post('/api/reservations', async (req, res, next) => {
  const { place_id, nom, immatriculation, email, date } = req.body || {};

  if (!place_id || !String(nom || '').trim() || !String(immatriculation || '').trim()) {
    return res.status(400).json({ error: 'Veuillez renseigner la place, votre nom et votre immatriculation.' });
  }
  if (!DATE_RE.test(date || '') || date < today()) {
    return res.status(400).json({ error: 'La date doit être aujourd\'hui ou plus tard.' });
  }

  try {
    const [[place]] = await db.query(
      'SELECT p.id, p.code, z.tarif_jour FROM places p JOIN zones z ON z.id = p.zone_id WHERE p.id = ?',
      [place_id]
    );
    if (!place) return res.status(400).json({ error: 'Place inconnue.' });

    const [result] = await db.query(
      'INSERT INTO reservations (place_id, nom, immatriculation, email, date, montant) VALUES (?, ?, ?, ?, ?, ?)',
      [place.id, nom.trim(), immatriculation.trim().toUpperCase(), email || null, date, place.tarif_jour]
    );
    res.status(201).json({
      id: result.insertId,
      reference: reference(result.insertId),
      place: place.code,
      date,
      montant: Number(place.tarif_jour),
      instance: INSTANCE,
      message: 'Réservation enregistrée avec succès.',
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Cette place vient d\'être réservée pour cette date. Choisissez-en une autre.' });
    }
    next(err);
  }
});

function messageDb(code) {
  const c = db.config();
  return {
    ER_BAD_DB_ERROR: `La base "${c.database}" n'existe pas encore : lancez « npm run init-db » (création de la base et chargement des données).`,
    ER_NO_SUCH_TABLE: 'Les tables n\'existent pas encore : lancez « npm run init-db ».',
    ER_ACCESS_DENIED_ERROR: 'Accès refusé par MySQL : vérifiez user et password dans config.js.',
    ECONNREFUSED: `MySQL ne répond pas sur ${c.host}:${c.port} : vérifiez que le serveur MySQL est démarré (ou le Security Group RDS).`,
    ETIMEDOUT: `Délai dépassé vers ${c.host}:${c.port} : vérifiez l'endpoint et le Security Group RDS (port 3306).`,
    ENOTFOUND: `Hôte MySQL introuvable (${c.host}) : vérifiez host dans config.js.`,
  }[code];
}

app.use((err, req, res, next) => {
  console.error(err.code || '', err.message);
  if (!estConfiguree()) {
    return res.status(503).json({ error: 'Base de données non configurée : renseignez config.js (rechargé automatiquement).' });
  }
  const msg = messageDb(err.code);
  if (msg) return res.status(503).json({ error: msg });
  res.status(500).json({ error: 'Erreur serveur.' });
});

app.listen(PORT, () => {
  console.log(`SmartPark démarré sur http://localhost:${PORT} (instance ${INSTANCE})`);
});
