# language: Python, file: backend/app/main.py
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import UPLOAD_DIR, OUTPUT_DIR, TEMPLATE_DIR, ASSETS_DIR
from .api.videos import router as videos_router
from .api.templates import router as templates_router
from .api.projects import router as projects_router
from .api.render import router as render_router
from .api.system import router as system_router
from .api.local_fs import router as local_fs_router
from .api.assets import router as assets_router
from .api.presets import router as presets_router
from .api.captions import router as captions_router

app = FastAPI(
    title="Mass Video Editor API",
    description="High-performance batch video editor backend powered by FFmpeg & OpenCV",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Static file serving
app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")
app.mount("/outputs", StaticFiles(directory=str(OUTPUT_DIR)), name="outputs")
app.mount("/templates", StaticFiles(directory=str(TEMPLATE_DIR)), name="templates")
app.mount("/assets", StaticFiles(directory=str(ASSETS_DIR)), name="assets")

# Register API routes
app.include_router(videos_router)
app.include_router(templates_router)
app.include_router(projects_router)
app.include_router(render_router)
app.include_router(system_router)
app.include_router(local_fs_router)
app.include_router(assets_router)
app.include_router(presets_router)
app.include_router(captions_router)


@app.get("/api/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "Mass Video Editor API",
        "version": "2.0.0",
    }


@app.get("/")
async def root():
    return {"message": "Mass Video Editor Backend is running."}
