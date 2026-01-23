require('dotenv').config();
const express = require('express');
const sql = require('mssql');
const { BlobServiceClient } = require('@azure/storage-blob');
const multer = require('multer');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

// --- KONFIGURATION ---

// 1. Azure SQL Datenbank Verbindung
// --- KONFIGURATION (Hardcoded zum Testen) ---

const sqlConfig = {
    user: 'adminhanna',
    password: 'Hanschg0',
    database: 'cloud-kitchen-hanschgo',
    server: 'cloud-kitchen-hanschgo.database.windows.net', // Wichtig: .database.windows.net ergänzt
    options: {
        encrypt: true,
        trustServerCertificate: false 
    }
};

// Hier den langen String direkt zwischen die ' ' packen:
const connectionString = 'DefaultEndpointsProtocol=https;AccountName=cloudkitchenspeicher;AccountKey=CzwpkRoTyRt4BHywch5D6WXW9UFbqeuu74uuF+qh0fm/vMQoDLDVcmUa5egQGRi8fCxLboxcHzvE+AStmB3QjQ==;EndpointSuffix=core.windows.net';

const blobServiceClient = BlobServiceClient.fromConnectionString(connectionString);
const containerName = "recipe-images";

console.log("🚀 Versuche Server mit festen Zugangsdaten zu starten...");

// 2. Azure Blob Storage Verbindung (für Bilder)
// Falls noch kein Key in der .env steht, stürzt es hier ab. 
// Für den lokalen Start ohne Azure-Bilder kannst du die nächsten 2 Zeilen auskommentieren.
// Ersetze den Block unter // 2. Azure Blob Storage Verbindung durch:

// const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;

//if (!connectionString) {
//    console.error("❌ FEHLER: AZURE_STORAGE_CONNECTION_STRING ist nicht definiert!");
//    console.log("Aktuelle Umgebungsvariablen:", process.env);
//    process.exit(1); // Stoppt den Server kontrolliert mit Fehlermeldung
//}

//const blobServiceClient = BlobServiceClient.fromConnectionString(connectionString);
//const containerName = "recipe-images";
// Datei-Upload Vorbereitung (Speichert Bild kurz im Arbeitsspeicher)
const upload = multer({ storage: multer.memoryStorage() });


// --- API ROUTEN ---

// GET: Alle Rezepte holen
app.get('/api/recipes', async (req, res) => {
    try {
        await sql.connect(sqlConfig);
        // Wir holen einfach alles (*), das schließt die neue Spalte 'ingredients' automatisch ein
        const result = await sql.query`SELECT * FROM Recipes`;
        res.json(result.recordset);
    } catch (err) {
        console.error("Fehler beim Laden:", err.message);
        res.status(500).send("Datenbankfehler: " + err.message);
    }
});

// POST: Neues Rezept speichern (Mit Zutaten!)
app.post('/api/recipes', upload.single('image'), async (req, res) => {
    // Hier holen wir jetzt auch 'ingredients' aus dem Frontend ab
    const { title, description, ingredients } = req.body;
    const file = req.file;
    let imageUrl = '';

    try {
        // A. Bild hochladen (Nur wenn ein Bild ausgewählt wurde)
        if (file) {
            const containerClient = blobServiceClient.getContainerClient(containerName);
            // Erstellt den Container, falls er nicht existiert
            await containerClient.createIfNotExists({ access: 'blob' });
            
            const blobName = new Date().getTime() + '-' + file.originalname;
            const blockBlobClient = containerClient.getBlockBlobClient(blobName);
            
            await blockBlobClient.uploadData(file.buffer);
            imageUrl = blockBlobClient.url;
        }

        // B. Daten in SQL speichern (JETZT MIT INGREDIENTS)
        await sql.connect(sqlConfig);
        
        // SQL-Befehl angepasst: ingredients hinzugefügt
        await sql.query`INSERT INTO Recipes 
            (title, description, ingredients, imageUrl) 
            VALUES 
            (${title}, ${description}, ${ingredients}, ${imageUrl})`;

        res.status(201).json({ message: 'Rezept erfolgreich gespeichert!', imageUrl });
        
    } catch (err) {
        console.error("Fehler beim Speichern:", err.message);
        res.status(500).send("Serverfehler: " + err.message);
    }
});

// Server starten
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Backend läuft auf Port ${PORT}`));