<script setup>
import { ref, onMounted, computed } from 'vue'; // 'computed' importieren
import axios from 'axios';

const recipes = ref([]);
// NEU: ingredients im leeren Objekt
const newRecipe = ref({ title: '', description: '', ingredients: '' });
const selectedFile = ref(null);

const API_URL = 'http://localhost:3000/api/recipes';

// --- Sortier-Logik (Alphabetisch) ---
const sortedRecipes = computed(() => {
  // Wir erstellen eine Kopie [...] und sortieren sie
  return [...recipes.value].sort((a, b) => {
    return a.title.localeCompare(b.title);
  });
});

const fetchRecipes = async () => {
  try {
    const response = await axios.get(API_URL);
    recipes.value = response.data;
  } catch (error) {
    console.error("Fehler beim Laden:", error);
  }
};

const onFileSelected = (event) => {
  selectedFile.value = event.target.files[0];
};

const submitRecipe = async () => {
  const formData = new FormData();
  formData.append('title', newRecipe.value.title);
  formData.append('description', newRecipe.value.description);
  // NEU: Zutaten mitsenden
  formData.append('ingredients', newRecipe.value.ingredients);
  
  if (selectedFile.value) {
    formData.append('image', selectedFile.value);
  }

  try {
    await axios.post(API_URL, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    // Formular leeren
    newRecipe.value = { title: '', description: '', ingredients: '' };
    selectedFile.value = null;
    await fetchRecipes();
  } catch (error) {
    console.error("Fehler beim Speichern:", error);
  }
};

onMounted(fetchRecipes);
</script>

<template>
  <div class="container">
    <h1>Cloud Kitchen 🍳</h1>
    
    <div class="card">
      <h2>Neues Rezept</h2>
      <input v-model="newRecipe.title" placeholder="Rezept Name (z.B. Kaiserschmarrn)" />
      
      <textarea v-model="newRecipe.ingredients" placeholder="Zutaten (z.B. Eier, Mehl, Milch...)"></textarea>
      
      <textarea v-model="newRecipe.description" placeholder="Zubereitungsschritte..."></textarea>
      
      <input type="file" @change="onFileSelected" />
      <button @click="submitRecipe">Rezept Speichern</button>
    </div>

    <hr />

    <h2>Meine Rezepte (A-Z)</h2>
    <div class="grid">
      <div v-for="recipe in sortedRecipes" :key="recipe.id" class="recipe-card">
        <img v-if="recipe.imageUrl" :src="recipe.imageUrl" alt="Rezept Bild" />
        <div class="content">
          <h3>{{ recipe.title }}</h3>
          
          <div v-if="recipe.ingredients" class="ingredients-box">
            <strong>Zutaten:</strong>
            <p>{{ recipe.ingredients }}</p>
          </div>

          <strong>Zubereitung:</strong>
          <p>{{ recipe.description }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.container { max-width: 800px; margin: 0 auto; font-family: sans-serif; padding: 20px; }
.card { background: #f4f4f4; padding: 20px; margin-bottom: 20px; border-radius: 8px; display: flex; flex-direction: column; gap: 10px; }

/* Eingabefelder hübscher machen */
input, textarea { padding: 10px; border: 1px solid #ccc; border-radius: 4px; font-family: inherit; }
textarea { min-height: 80px; resize: vertical; }

.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 20px; }
.recipe-card { border: 1px solid #ddd; border-radius: 8px; overflow: hidden; background: white; box-shadow: 0 2px 5px rgba(0,0,0,0.1); }
.recipe-card img { width: 100%; height: 200px; object-fit: cover; }
.content { padding: 15px; }
.content h3 { margin-top: 0; color: #333; }

.ingredients-box { background: #fffbe6; padding: 10px; margin-bottom: 10px; border-radius: 4px; border-left: 3px solid #ffd700; }

button { background-color: #0078d4; color: white; border: none; padding: 12px; cursor: pointer; border-radius: 4px; font-weight: bold; }
button:hover { background-color: #005a9e; }
hr { margin: 40px 0; border: 0; border-top: 1px solid #eee; }
</style>