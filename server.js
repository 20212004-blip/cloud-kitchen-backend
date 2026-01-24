require('dotenv').config();
const express = require('express');
const sql = require('mssql');
const { BlobServiceClient } = require('@azure/storage-blob');
const multer = require('multer');
const cors = require('cors');
const path = require('path'); // Neu: Für die Pfadverwaltung

const app = express();
app.use(express.json());
app.use(cors());

// --- 1. FRONTEND INTEGRATION ---
// Hiermit liefert das Backend dein Frontend aus dem "public" Ordner aus
app.use(express.static(path.join(__dirname, 'public')));

// --- 2. KONFIGURATION (Nutzt deine exakten Namen aus Azure) ---
const sqlConfig = {
    user: process.env.SQL_USER,         // adminhanna
    password: process.env.SQL_PASSWORD, 
    database: process.env.SQL_DATABASE, // cloud-kitchen-hanschgo
    server: process.env.SQL_SERVER,     // cloud-kitchen-hanschgo.database.windows.net
    options: {
        encrypt: true,
        trustServerCertificate: false 
    }
};

const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
const blobServiceClient = connectionString 
    ? BlobServiceClient.fromConnectionString(connectionString) 
    : null;

const containerName = "recipe-images";
const upload = multer({ storage: multer.memoryStorage() });

// --- 3. API ROUTEN ---

// Rezepte aus der SQL Database laden (Strukturierte Daten)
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

// Rezept speichern (SQL Text + Blob Storage Bild)
app.post('/api/recipes', upload.single('image'), async (req, res) => {
    const { title, description, ingredients } = req.body;
    const file = req.file;
    let imageUrl = '';

    try {
        // Bild in den Blob Storage hochladen (Unstrukturierte Daten)
        if (file && blobServiceClient) {
            const containerClient = blobServiceClient.getContainerClient(containerName);
            await containerClient.createIfNotExists({ access: 'blob' });
            
            const blobName = new Date().getTime() + '-' + file.originalname;
            const blockBlobClient = containerClient.getBlockBlobClient(blobName);
            
            await blockBlobClient.uploadData(file.buffer);
            imageUrl = blockBlobClient.url;
        }

        // Textdaten in SQL speichern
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

// --- 4. FRONTEND FALLBACK ---
// Wichtig: Leitet alle anderen Anfragen an die index.html weiter (für Single Page Apps)
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Cloud Kitchen Backend auf Port ${PORT} gestartet`));