# Project Implementation Plan: Photo Curation Extension App

## 1. Project Overview & Architecture

An integrated web application comprising a **Chrome Extension (Angular v22 with Tailwind/SCSS)** that allows photographers and clients to interact with client galleries without constantly opening a browser tab, backed by a **Fastify (Node.js)** REST API, **MongoDB** for structured data storage, and **Cloudflare R2** (S3-compatible) for secure high-res photo and thumbnail storage.

---

## 2. Tech Stack & Repository Structure

- **Frontend / Extension:** Angular (Manifest V3 Extension structure: Popup, Options page, Content script if needed, Background Service Worker).
- **Backend:** Node.js, Fastify, `@fastify/cors`, `@fastify/jwt`, `@fastify/multipart`.
- **Database:** MongoDB (using Mongoose or native MongoDB driver).
- **Storage:** Cloudflare R2 via AWS SDK v3 (`@aws-sdk/client-s3`).

```text
photo-curation-app/
├── backend/
│   ├── src/
│   │   ├── config/          # DB connection, R2 client setup
│   │   ├── models/          # Mongoose schemas (User, Gallery, Photo, Wishlist)
│   │   ├── routes/          # Fastify route plugins (auth, galleries, photos, wishlist)
│   │   ├── plugins/         # JWT auth & multipart plugins
│   │   └── server.ts        # Fastify app entry point
│   ├── package.json
│   └── .env.example
│
└── extension/
    ├── src/
    │   ├── app/             # Angular components, services, routing
    │   ├── background/      # Service worker scripts
    │   ├── manifest.json    # Chrome Extension Manifest V3 configuration
    │   └── index.html
    ├── angular.json
    └── package.json
```

---

## 3. Database Schema Design (MongoDB)

### User / Photographer Schema (`User`)

- `email`: String (Unique, Required)
- `passwordHash`: String (Required)
- `fullName`: String
- `createdAt`: Date

### Gallery Schema (`Gallery`)

- `photographerId`: ObjectId (Ref: User)
- `clientName`: String
- `clientEmail`: String
- `eventDate`: Date
- `albumLimit`: Number (Default: 50)
- `accessToken`: String (UUID for secure client access links)
- `isSubmitted`: Boolean (Default: false)
- `createdAt`: Date

### Photo Schema (`Photo`)

- `galleryId`: ObjectId (Ref: Gallery)
- `thumbnailKey`: String (Cloudflare R2 path for grid view)
- `previewKey`: String (Cloudflare R2 path for lightbox)
- `originalKey`: String (Cloudflare R2 path for full-res export)
- `fileName`: String
- `sortOrder`: Number
- `createdAt`: Date

### Wishlist Schema (`Wishlist`)

- `galleryId`: ObjectId (Ref: Gallery)
- `photoIds`: Array of ObjectIds (Ref: Photo)
- `updatedAt`: Date

---

## 4. Phase-by-Phase Development Milestones

### Phase 1: Backend Setup & Fastify Core

1. Initialize Fastify server with environment configuration (`dotenv`).
2. Connect MongoDB using Mongoose with connection pooling and error handling.
3. Configure Cloudflare R2 connection client (`@aws-sdk/client-s3`) using R2 S3-compatible credentials and endpoint.
4. Set up authentication plugin using `@fastify/jwt` for photographer login and secure token validation for clients.

### Phase 2: Backend API Endpoints

- **Auth Routes (`/api/v1/auth`)**:
  - `POST /register`: Register photographer account.
  - `POST /login`: Authenticate and return JWT.
- **Gallery Routes (`/api/v1/galleries`)**:
  - `POST /`: Create a new gallery and generate unique `accessToken`.
  - `GET /`: List all galleries for logged-in photographer.
  - `GET /token/:accessToken`: Validate client token and fetch gallery metadata + photos.
- **Photo & Upload Routes (`/api/v1/photos`)**:
  - `POST /upload`: Handle multi-part image uploads, process/generate thumbnails, and push keys to Cloudflare R2 bucket.
- **Wishlist Routes (`/api/v1/wishlist`)**:
  - `GET /:galleryId`: Fetch current client wishlist selections.
  - `PUT /:galleryId`: Update wishlist items (enforcing `albumLimit` validation).
  - `POST /:galleryId/submit`: Lock gallery and mark as submitted.

### Phase 3: Angular Chrome Extension Architecture

1. **Manifest V3 Setup (`manifest.json`)**:
   - Configure permissions (`storage`, `activeTab`, `identity`).
   - Define popup action popup HTML (`popup.html`).
   - Set up background service worker for token and session persistence.
2. **Angular App Configuration**:
   - Configure Angular for extension bundling (routing strategy using `MemoryLocationStrategy` or hash routing if necessary).
   - Build core Angular Services:
     - `AuthService`: Handle photographer JWT storage in `chrome.storage.local`.
     - `ApiService`: Fastify HTTP client with interceptors for auth headers.
     - `GalleryService`: Manage state for viewing photos and updating wishlists.

### Phase 4: UI Components & Extension Views

1. **Photographer Dashboard View**:
   - Gallery creation form (Client Name, Email, Album Limit).
   - Multi-file image uploader with progress bar.
   - Gallery list view showing submission statuses and generated shareable links.
2. **Client Portal View (Extension Popup / Dedicated Tab)**:
   - Secure token entry or automatic token recognition.
   - Responsive photo grid with lazy loading.
   - Lightbox modal for high-resolution inspection.
   - Persistent wishlist counter header (`Picks: 38 / 50`) with instant visual toggle feedback.
   - Final submission confirmation modal.

---

## 5. Environment Variables (`.env.example`)

```env
PORT=3000
MONGODB_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/photo_curation?retryWrites=true&w=majority
JWT_SECRET=super_secret_jwt_key_change_in_production
R2_ENDPOINT=https://<account_id>.r2.cloudflarestorage.com
R2_ACCESS_KEY_ID=your_r2_access_key
R2_SECRET_ACCESS_KEY=your_r2_secret_key
R2_BUCKET_NAME=photo-curation-bucket
```
