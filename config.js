// Configuration de la base de données MySQL (Amazon RDS).
// Remplacez les valeurs entre crochets par celles de votre instance RDS,
// puis lancez : npm run init-db  (l'application recharge ce fichier automatiquement)
module.exports = {
  host: '[DATABASE-ENDPOINT]',
  port: 3306,
  user: '[USERNAME]',
  password: '[PASSWORD]',
  database: 'smartpark_db',
  connectionLimit: 10,
};
