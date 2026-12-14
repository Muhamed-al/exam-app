const fs = require('fs');
const mysql = require('mysql2/promise');

const CONFIG_PATH = require.resolve('./config');
let config;
let pool;

function charger() {
  try {
    delete require.cache[CONFIG_PATH];
    const nouvelle = require(CONFIG_PATH);
    if (pool) pool.end().catch(() => {});
    config = nouvelle;
    pool = mysql.createPool({
      host: config.host,
      port: config.port,
      user: config.user,
      password: config.password,
      database: config.database,
      connectionLimit: config.connectionLimit,
      connectTimeout: 5000,
      dateStrings: true,
    });
    console.log(`Configuration base chargée (host : ${config.host})`);
  } catch (err) {
    console.error('config.js invalide, ancienne configuration conservée :', err.message);
  }
}

charger();
// config.js est renseigné sur l'instance (Session Manager) alors que l'appli tourne déjà : rechargement sans redémarrage
fs.watchFile(CONFIG_PATH, { interval: 2000 }, charger);

module.exports = {
  query: (...args) => pool.query(...args),
  getConnection: () => pool.getConnection(),
  config: () => config,
};
