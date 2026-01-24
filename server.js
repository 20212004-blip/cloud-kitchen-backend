// dotenv NUR lokal benutzen (Azure ignoriert .env)
if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config();
}

const express = require('express');
const sql = require('mssql');
const { BlobServiceClient } = require('@azure/storage-blob');
const multer = require('multer');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(express.json());
app.use(cors());

// -------------------------------
// 1. FRONTEND (public Ordner)
// -------------------------------
app.use(express.static(path.join(__dirname, 'public')));

// -------------------------------
// 2. SQL KONFIGURATION
// -------------------------------
const sqlConfig = {
  user: process.env.SQL_USER,
  password: process.env.SQL_PASSWORD,
  database: process.env.SQL_DATABASE,
  server: process.env.SQL_SERVER,
  options: {
    encrypt: true,
    trustServerCertificate: false
  }
};

let sqlPool;

async function getSqlPool() {
  if (!sqlPool) {
    sqlPool = await sql.connect(sqlConfig);
    console.log('✅ SQL verbunden');
  }
  return sqlPool;
}

// -------------------------------
// 3. BLOB STORAGE KONFIGURATION
// -------------------------------
const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;

const blobServiceClient = connectionString
  ? BlobServiceClient.fromConnectionString(connectionString)
  : null;

const containerName = 'recipe-images';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 } // 5 MB
});

// -------------------------------
// 4. API ROUTEN
// -------------------------------

// GET: Rezepte laden
app.get('/api/recipes', async (req, res) => {
  try {
    const pool = await getSqlPool();
    const result = await pool.query`SELECT * FROM Recipes`;
    res.json(result.recordset);
  } catch (err) {
    console.error('❌ SQL Fehler:', err);
    res.status(500).send('Datenbankfehler');
  }
});

// POST: Rezept speichern
app.post('/api/recipes', upload.single('image'), async (req, res) => {
  const { title, description, ingredients } = req.body;
  const file = req.file;
  let imageUrl = '';

  try {
    // ---- Blob Upload ----
    if (file && blobServiceClient) {
      const containerClient =
        blobServiceClient.getContainerClient(containerName);

      await containerClient.createIfNotExists({ access: 'blob' });

      const blobName = `${Date.now()}-${file.originalname}`;
      const blockBlobClient =
        containerClient.getBlockBlobClient(blobName);

      await blockBlobClient.uploadData(file.buffer);
      imageUrl = blockBlobClient.url;
    }

    // ---- SQL Insert ----
    const pool = await getSqlPool();
    await pool.query`
      INSERT INTO Recipes (title, description, ingredients, imageUrl)
      VALUES (${title}, ${description}, ${ingredients}, ${imageUrl})
    `;

    res.status(201).json({
      message: 'Erfolgreich gespeichert!',
      imageUrl
    });

  } catch (err) {
    console.error('❌ Speicherfehler:', err);
    res.status(500).send('Serverfehler');
  }
});

// -------------------------------
// 5. SPA FALLBACK
// -------------------------------
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// -------------------------------
// 6. SERVER START (Azure Pflicht)
// -------------------------------
const PORT = process.env.PORT;

console.log('PORT:', PORT);
console.log('SQL:', process.env.SQL_SERVER ? 'OK' : 'FEHLT');
console.log(
  'BLOB:',
  process.env.AZURE_STORAGE_CONNECTION_STRING ? 'OK' : 'FEHLT'
);

app.listen(PORT, () => {
  console.log(`🚀 Cloud Kitchen läuft auf Port ${PORT}`);
});
