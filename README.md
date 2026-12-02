# Auto-Ghost — Editor de Vídeos em Massa com Template Personalizável

Aplicação web moderna para edição, enquadramento, anti-fingerprint e processamento de vídeos em lote com suporte para até **100 vídeos simultâneos**.

Repositório oficial: [github.com/gilwanderson785/Auto-Ghost](https://github.com/gilwanderson785/Auto-Ghost)

---

## 🚀 Como Executar

### 1. Iniciar Tudo Automaticamente
Dê um duplo clique no arquivo:
```cmd
start_all.bat
```
Ou execute individualmente:

#### Backend (FastAPI + OpenCV + FFmpeg)
Execute `backend\start_backend.bat` ou pelo terminal:
```bash
cd backend
python run.py
```
> Disponível em: `http://localhost:8000`  
> Documentação Swagger: `http://localhost:8000/docs`

#### Frontend (React + TypeScript + Vite + Tailwind CSS)
Execute `frontend\start_frontend.bat` ou pelo terminal:
```bash
cd frontend
npm run dev
```
> Disponível em: `http://localhost:5173`

---

## 🛠️ Stack Tecnológica

### Frontend
- **React 19** + **TypeScript**
- **Vite** (Build ultrarrápido)
- **Tailwind CSS** (Tema escuro profissional no estilo CapCut/Canva)
- **Lucide Icons**
- **Zustand** (Estado global reativo)
- **JSZip** & **Canvas-Confetti** (Exportação em lote e feedback visual)

### Backend
- **Python 3.12**
- **FastAPI** & **Uvicorn**
- **OpenCV** (`opencv-python-headless` para detecção de bordas multi-frame)
- **FFmpeg** (Composição, crop, scale, enquadramento e áudio AAC)
- **Pydantic v2**

---

## ✨ Funcionalidades Principais

1. **Upload em Massa de Vídeos:**
   - Suporte a até 100 arquivos (`.mp4`, `.mov`, `.webm`, `.mkv`).
   - Drag & drop intuitivo.
   - Extração automática de miniaturas, duração e resolução.
   - Botão para gerar vídeos de demonstração com 1 clique no navegador.

2. **Template Visual & Área de Vídeo (Slot):**
   - Upload de imagens em PNG, JPG, JPEG e WEBP (vertical 1080x1920 ou resoluções customizadas).
   - Três modelos pré-configurados prontos (Cortes Reais 9:16, Dark Podcast Frame e Cyberpunk Glow).
   - Retângulo de enquadramento interativo com 8 alças de redimensionamento e arrasto suave.
   - Sincronização bidirecional em tempo real com as coordenadas numéricas (X, Y, Largura, Altura).
   - Guias inteligentes com alinhamento magnético ao centro.
   - Sobreposição de **Safe Area (Instagram Reels / TikTok)** para evitar cortes na interface.

3. **Enquadramento & Transformações:**
   - Modos: **Cover**, **Contain**, **Stretch** e **Smart Crop**.
   - Zoom contínuo (50% a 300%).
   - Deslocamento interno (Offset X / Y) por arrasto direto ou controles numéricos.
   - Rotação rápida em 90°, 180° e 270°.

4. **Limpeza Inteligente de Bordas (Pretas / Brancas):**
   - Detecção automática baseada em sensibilidade ajustável.
   - Algoritmo OpenCV multi-frame (amostras distribuídas em 5%, 20%, 40%, 60%, 80% e 95% do vídeo).
   - Comparador visual **Antes / Depois** de recorte.
   - Ajuste manual fino de corte em pixels (Topo, Base, Esquerda, Direita).

5. **Configuração Global vs Individual:**
   - Alterne instantaneamente entre aplicar configurações a **Todos os vídeos** ou **Apenas a este vídeo**.

6. **Mosaico & Renderização:**
   - **Preview em Massa:** Verifique o enquadramento de todos os vídeos lado a lado em um grid responsivo antes de processar.
   - **Processamento em Lote:** Modal com contadores ao vivo (Total, Finalizados, Processando, Aguardando, Erros), barra de progresso e seletor de workers concorrentes (1 a 4).
   - Download individual de vídeos renderizados ou exportação direta de arquivo `.zip` com todos os vídeos finalizados.

7. **Persistência de Projeto:**
   - Exportação e importação de projetos em arquivo `.json` completo.

8. **Camuflagem Anti-Detecção & Quebra de Fingerprint (Anti-Cópia):**
   - **Retiming 1.04x:** Aceleração imperceptível do vídeo e áudio em sincronia (`setpts=PTS/1.04` e `atempo=1.04`) para quebrar correspondência temporal de frames.
   - **Reenquadramento Vertical 1080x1920:** Crop central dinâmico forçado para Shorts, Reels e TikTok.
   - **Injeção de Ruído Temporal:** Grão microscópico de filme (`noise=alls=3:allf=t`) alterando os valores hexadecimais dos pixels sem perda visual.
   - **Calibração de Cor:** Elevação de contraste (+5%) e saturação (+4%).
   - **Framerate Padronizado:** 30 FPS cravados.
   - **Fingerprint Acústico:** Corte passa-altas de 80Hz (limpeza de sub-graves), leve modulação de pitch (+1%) e reamostragem a 44.1kHz.
   - **Otimização de Entrega:** Otimização `+faststart` para carregamento imediato nas redes sociais.

