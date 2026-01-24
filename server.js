require('dotenv').config();
const express = require('express');
const sql = require('mssql');
const { BlobServiceClient } = require('@azure/storage-blob');
const multer = require('multer');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

// --- KONFIGURATION (Sicher über Umgebungsvariablen) ---

const sqlConfig = {
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    server: process.env.DB_SERVER,
    options: {
        encrypt: true,
        trustServerCertificate: false 
    }
};

// Keine Sorge: Azure App Service füllt diesen Wert automatisch aus!
const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;

// Falls lokal gestartet wird und die .env fehlt, geben wir einen Hinweis
if (!connectionString) {
    console.warn("⚠️ Warnung: AZURE_STORAGE_CONNECTION_STRING nicht gefunden. Uploads werden fehlschlagen.");
}

const blobServiceClient = connectionString 
    ? BlobServiceClient.fromConnectionString(connectionString) 
    : null;

const containerName = "recipe-images";
const upload = multer({ storage: multer.memoryStorage() });

// --- API ROUTEN ---

app.get('/api/recipes', async (req, res) => {
    try {
        await sql.connect(sqlConfig);
        const result = await sql.query`SELECT * FROM Recipes`;
        res.json(result.recordset);
    } catch (err) {
        console.error("Fehler beim Laden:", err.message);
        res.status(500).send("Datenbankfehler");
    }
});

app.post('/api/recipes', upload.single('image'), async (req, res) => {
    const { title, description, ingredients } = req.body;
    const file = req.file;
    let imageUrl = '';

    try {
        if (file && blobServiceClient) {
            const containerClient = blobServiceClient.getContainerClient(containerName);
            await containerClient.createIfNotExists({ access: 'blob' });
            
            const blobName = new Date().getTime() + '-' + file.originalname;
            const blockBlobClient = containerClient.getBlockBlobClient(blobName);
            
            await blockBlobClient.uploadData(file.buffer);
            imageUrl = blockBlobClient.url;
        }

        await sql.connect(sqlConfig);
        await sql.query`INSERT INTO Recipes 
            (title, description, ingredients, imageUrl) 
            VALUES 
            (${title}, ${description}, ${ingredients}, ${imageUrl})`;

        res.status(201).json({ message: 'Erfolgreich gespeichert!', imageUrl });
        
    } catch (err) {
        console.error("Fehler beim Speichern:", err.message);
        res.status(500).send("Serverfehler");
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Backend sicher gestartet auf Port ${PORT}`));