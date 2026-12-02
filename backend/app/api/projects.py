# language: Python, file: backend/app/api/projects.py
from fastapi import APIRouter, HTTPException
import json
import uuid
import re
from ..config import PROJECTS_DIR
from ..models.project import ProjectConfig

router = APIRouter(prefix="/api/projects", tags=["Projects"])


def safe_project_id(project_id: str) -> str:
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", project_id):
        raise HTTPException(status_code=400, detail="Identificador de projeto inválido.")
    return project_id

@router.post("/save")
async def save_project(config: ProjectConfig):
    """
    Saves project configuration to disk.
    """
    project_id = safe_project_id(config.id) if config.id else f"proj-{uuid.uuid4().hex[:8]}"
    config.id = project_id
    file_path = PROJECTS_DIR / f"{project_id}.json"

    with open(file_path, "w", encoding="utf-8") as f:
        f.write(config.model_dump_json(indent=2))

    return {"status": "saved", "projectId": project_id}

@router.get("/{project_id}")
async def get_project(project_id: str):
    """
    Retrieves saved project configuration.
    """
    file_path = PROJECTS_DIR / f"{safe_project_id(project_id)}.json"
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Projeto não encontrado.")

    with open(file_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    return data
