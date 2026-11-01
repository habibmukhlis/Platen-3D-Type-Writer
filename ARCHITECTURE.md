# Platen: 3D Typewriter — Complete Architectural, 3D & Mechanical Engineering Reference

> [!IMPORTANT]
> **Purpose of this Document**: This manual documents the complete internal architecture of **Platen: 3D Typewriter** ([`d:\PROJECTS\Mechanical Typer`](file:///d:/PROJECTS/Mechanical%20Typer)) down to exact 3D world coordinates, kinematic equations, millisecond timing curves, procedural geometry generators, PBR textures, and event pipelines. Use this reference whenever modifying 3D parts, tuning mechanical physics, adding keys/typebars, or extending features.

---

## 1. High-Level System Architecture & Data Flow

Platen is built on a **decoupled singleton core + reactive UI/R3F bridge** pattern. The mechanical state, document model, paper canvas texture, procedural audio, and biometric ledger live outside React in a single persistent [`Core`](file:///d:/PROJECTS/Mechanical%20Typer/src/app/core.ts#L7-L14) instance so 60–120 FPS physics and audio never trigger React re-renders on every frame.

```mermaid
flowchart TB
    subgraph InputLayer["1. Input & Event Capture"]
        KB["Physical Keyboard / Window Events"]
        IME["Hidden Textarea (.ime-input)"]
        IM["InputManager (src/input/InputManager.ts)"]
        KB --> IM
        IME --> IM
    end

    subgraph CoreEngine["2. Singleton Core (src/app/core.ts)"]
        MS["MachineState (src/machine/machineState.ts)<br/>Actors, Escapement, Carriage, Shift, Ribbon"]
        MAN["Manuscript (src/document/Manuscript.ts)<br/>Pages[44][72], Overstrike History, Undo/Redo"]
        PT["PaperTexture (src/document/PaperTexture.ts)<br/>2480x3508 300-DPI CanvasTexture"]
        AUD["MechanicalAudio (src/audio/MechanicalAudio.ts)<br/>Web Audio Noise + Biquad + Oscillator Synth"]
        LED["KeystrokeLedger (src/recorder/KeystrokeLedger.ts)<br/>IKI Flight Time, Shannon Entropy, SHA-256"]
    end

    subgraph R3FScene["3. 3D Scene & Frame Loop (src/scene/)"]
        TS["TypewriterScene.tsx (R3F Canvas)"]
        MACH["Machine.tsx (useFrame 60fps Loop)"]
        BM["buildMachine.ts (Procedural 3D CAD Graph)"]
        MAT["Materials.ts (15 Procedural PBR Materials)"]
        CAM["CameraController.tsx (OrbitControls + 4 Modes)"]
        PICK["PartPicker.tsx + partHighlight.ts (Raycaster)"]
        ENV["Lighting.tsx + DeskSet + DeskPlanet + EarthPlanet"]
    end

    subgraph StateAndUI["4. Zustand Store & HUD (src/app/store.ts & src/ui/)"]
        STORE["useStore (Zustand State)"]
        HUD["Overlay.tsx / ControlDesk.tsx / CustomizeDrawer.tsx"]
        EXP["Export Pipeline (PDF, DOCX, HTML, MD, TXT, ZIP)"]
        STEG["SteganographyEncoder.ts (Zero-Width Seal)"]
        REC["CanvasVideoRecorder.ts (60fps WebM + Audio)"]
    end

    IM -->|"machine.press() / pressUnicode()"| MS
    IM -->|"ledger.record()"| LED
    MS -->|"manuscript.apply(TYPE_CHAR)"| MAN
    MS -->|"machine.bus events"| AUD
    MAN -->|"manuscript.bus 'changed' / 'structure'"| PT
    MAN -->|"manuscript.bus"| STORE
    MACH -->|"machine.update(deltaMs)"| MS
    MACH -->|"Mutates Object3D transforms & BufferAttributes"| BM
    PT -->|"texture.needsUpdate = true"| BM
    STORE <--> HUD
    STORE --> MACH
    STORE --> CAM
    STORE --> ENV
    PICK -->|"selectPart(id)"| STORE
    MAN --> EXP
    LED --> EXP
    STEG --> EXP
    TS --> REC
    AUD --> REC
```

### Directory & Module Map

| Layer | File | Responsibility |
| :--- | :--- | :--- |
| **Bootstrap** | [main.tsx](file:///d:/PROJECTS/Mechanical%20Typer/src/main.tsx) | Preloads `Courier Prime` (400 & 700 weight) with a 1800ms race timeout before mounting React so canvas textures never render fallback fonts. |
| **Root & Wiring** | [App.tsx](file:///d:/PROJECTS/Mechanical%20Typer/src/app/App.tsx) | Checks WebGL availability, instantiates [`Core`](file:///d:/PROJECTS/Mechanical%20Typer/src/app/core.ts#L7-L14) and [`InputManager`](file:///d:/PROJECTS/Mechanical%20Typer/src/input/InputManager.ts#L12-L249), bridges [`EventBus`](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/events.ts#L11-L33) events to [`useStore`](file:///d:/PROJECTS/Mechanical%20Typer/src/app/store.ts#L175-L348), and renders `<Sidebar />`, `<TypewriterScene />`, `<Overlay />`, and `.ime-input`. |
| **Core Singleton** | [core.ts](file:///d:/PROJECTS/Mechanical%20Typer/src/app/core.ts) | Holds the single tab-wide instances of `Manuscript`, `MachineState`, `MechanicalAudio`, `PaperTexture`, and `KeystrokeLedger`, plus `wireAudio()`. Exposed on `window.__impactCore` for debugging. |
| **Reactive Store** | [store.ts](file:///d:/PROJECTS/Mechanical%20Typer/src/app/store.ts) | Zustand store holding UI state, camera mode, theme, lighting parameters, explode/cutaway state, typography pitch/spacing, part inspection, and trace chains. |
| **Kinematics & Physics** | [constants.ts](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/constants.ts), [keyboardLayout.ts](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/keyboardLayout.ts), [machineState.ts](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/machineState.ts) | Defines key grid, typebar indices, timing constants, deterministic PRNG for ink jitter, in-flight keystroke `Actor` lifecycle, typebar clash detection, carriage return sequence, and displacement curves. |
| **3D CAD Builder** | [buildMachine.ts](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/buildMachine.ts) | **100% procedural Three.js geometry generator** (3,413 lines). Builds all 200+ parts, registers every part in the inspection graph, and constructs the dynamic paper & ribbon meshes. |
| **3D Scene & Loop** | [TypewriterScene.tsx](file:///d:/PROJECTS/Mechanical%20Typer/src/scene/TypewriterScene.tsx), [Machine.tsx](file:///d:/PROJECTS/Mechanical%20Typer/src/scene/Machine.tsx), [Materials.ts](file:///d:/PROJECTS/Mechanical%20Typer/src/scene/Materials.ts), [Lighting.tsx](file:///d:/PROJECTS/Mechanical%20Typer/src/scene/Lighting.tsx), [CameraController.tsx](file:///d:/PROJECTS/Mechanical%20Typer/src/scene/CameraController.tsx), [PartPicker.tsx](file:///d:/PROJECTS/Mechanical%20Typer/src/scene/PartPicker.tsx), [partHighlight.ts](file:///d:/PROJECTS/Mechanical%20Typer/src/scene/partHighlight.ts), [DeskPlanet.tsx](file:///d:/PROJECTS/Mechanical%20Typer/src/scene/DeskPlanet.tsx), [EarthPlanet.tsx](file:///d:/PROJECTS/Mechanical%20Typer/src/scene/EarthPlanet.tsx) | R3F `<Canvas>`, 60 FPS `useFrame` animation driver, 15 procedural PBR materials, dual-source studio + banker's lamp lighting, 4-mode camera controller, raycast part picker, and celestial desk globes. |
| **Document & Texture** | [Manuscript.ts](file:///d:/PROJECTS/Mechanical%20Typer/src/document/Manuscript.ts), [PaperTexture.ts](file:///d:/PROJECTS/Mechanical%20Typer/src/document/PaperTexture.ts), [draftStorage.ts](file:///d:/PROJECTS/Mechanical%20Typer/src/document/draftStorage.ts), [libraryStorage.ts](file:///d:/PROJECTS/Mechanical%20Typer/src/document/libraryStorage.ts) | Multi-page character cell grid (`Glyph[][][]`), overstrike history, undo/redo stacks, live 2480x3508px 2D canvas renderer (sheet & cyclic scroll modes), and `localStorage` persistence. |
| **Audio Engine** | [MechanicalAudio.ts](file:///d:/PROJECTS/Mechanical%20Typer/src/audio/MechanicalAudio.ts) | Zero-sample Web Audio API synthesizer generating 18 distinct mechanical sound events from a shared white-noise buffer, biquad filters, and oscillators. |
| **Authorship & Export** | [KeystrokeLedger.ts](file:///d:/PROJECTS/Mechanical%20Typer/src/recorder/KeystrokeLedger.ts), [CanvasVideoRecorder.ts](file:///d:/PROJECTS/Mechanical%20Typer/src/recorder/CanvasVideoRecorder.ts), [SteganographyEncoder.ts](file:///d:/PROJECTS/Mechanical%20Typer/src/steganography/SteganographyEncoder.ts), `src/export/*` | Biometric keystroke telemetry, zero-width Unicode steganography (`\uFEFF`, `\u200B`, `\u200C`, `\u2060`), 60 FPS WebM canvas+audio recorder, and PDF/DOCX/HTML/MD/TXT/ZIP exporters. |

---

## 2. 3D Models: Procedural CAD vs Static Assets

### Important Discovery: Static `.glb` / `.ply` Files vs Procedural Generation
Although `public/models/` contains static files (`chassis.glb`, `chassis.ply`, `Untitled.glb`, `Untitled.ply`, `chassis_glb.tsx`, and reference wireframes), **none of the `.glb` or `.ply` files are loaded by the running application**.
- Every single component of the typewriter, desk, banker's lamp, and celestial globes is generated **100% procedurally in TypeScript** using `THREE.Shape`, `THREE.ExtrudeGeometry`, `THREE.LatheGeometry`, `THREE.TubeGeometry`, `THREE.CatmullRomCurve3`, `THREE.InstancedMesh`, and custom parametric `THREE.BufferGeometry` vertex buffers.
- This guarantees zero network asset loading latency, crisp analytical normals, exact kinematic pivot alignment, and deterministic exploded-view disassembly.

---

## 3. Global 3D Coordinate System & Spatial Map

The Three.js world uses a right-handed coordinate system where **1 unit ≈ 1 cm**:
- **`+X` / `-X`**: Right (`+X`) and Left (`-X`) across the machine width. Centerline is `X = 0`.
- **`+Y` / `-Y`**: Vertical height (`+Y` is up).
  - Floor plane is at `Y = -0.02`.
  - Wooden desk top surface is at `Y = 2.4` (box centered at `Y = 1.2` with height `2.4`).
  - Typewriter rubber feet touch `Y = 2.1` (inside desk surface shadow), and the main chassis base pan sits at `Y = 2.4`.
- **`+Z` / `-Z`**: Depth (`+Z` is toward the user/front keyboard; `-Z` is toward the rear paper table).

### Key Spatial Landmarks in World Coordinates

| Landmark | Constant / Symbol | Coordinates `(X, Y, Z)` | Notes |
| :--- | :--- | :--- | :--- |
| **Print Point (Impact Target)** | `PRINT_POINT` | `(0, 14.6, -1.46)` | Exact point where every typebar slug strikes the ribbon against the front face of the platen (`PLATEN.z + PLATEN.r = -3.4 + 1.9 = -1.50`, plus `0.04` paper/ribbon thickness). |
| **Platen Roller Center** | `PLATEN` | `(0, 14.6, -3.4)` | Radius `r = 1.9`, length `len = 22.4` along X. |
| **Upper Loop Return Roller** | `topCenter` | `(0, 25.1, -4.8)` | `(0, PLATEN.y + 10.5, PLATEN.z - 1.4)`, radius `0.45` (`0.49` with clearance). Visible only when `feedMode === "scroll"`. |
| **Typebar Segment Arc Center** | `BASKET_CONFIG` | `(0, 12.8, -1.15)` | Radius `5.2`, `140°` fan (`-70°` to `+70°`), housing `44` slots (`43` keys + `1` IME). |
| **Key Lever Fulcrum Rod** | `LEVER_PIVOT` | `(0, 5.0, -2.8)` | Common transverse axle (`length = 31`) around which all 48 key levers pivot. |
| **Universal Bar** | `universalBar` | `(0, 4.0, 1.0)` | Transverse rod tripped beneath all key levers. |
| **Escapement Star Wheel** | `escapement.starWheel` | `(0, 11.1, -3.5)` | 15-tooth brass ratchet wheel & 10-tooth pinion meshing with the carriage rack at `(0, 11.18, -3.05)`. |
| **Ribbon Spools (L / R)** | `SPOOL_X, SPOOL_Y, SPOOL_Z` | `(±9.8, 13.25, 0.5)` | Recessed into circular cutouts in the left/right swept deck cowls. |
| **Ribbon Vibrator** | `vibrator` | `(0, 13.1, -1.36)` | Rises `+0.65` in `Y` and `-0.08` in `Z` during each strike so the ribbon covers `PRINT_POINT`. |
| **Chassis Base Pan** | `frame.chassis` | `(0, 2.4, 4.4)` | Dimensions `39.5 × 0.4 × 26.0`, spanning `X ∈ [-19.75, +19.75]`, `Z ∈ [-8.6, +17.4]`. |
| **Side Fenders (L / R)** | `frame.sidePanelL/R` | `(±19.6, 0, 0)` | Extruded S-curve profiles spanning `Z ∈ [-7.0, +16.2]`, `Y ∈ [2.4, 11.2]`. |
| **Banker's Desk Lamp** | `DeskSet` lamp group | `(-24, 2.4, 8)` | Spotlight bulb positioned at world `(-14.8, 24.9, 2.5)` aiming at `(0, 10, 0)`. |
| **Earth Desk Globe (Left)** | `EarthPlanet` | `(-28, 2.4, 2)` | Scale `2.4`, 23.4° axial tilt, procedural continents + orbiting Luna. |
| **Gas Giant Desk Globe (Right)** | `DeskPlanet` | `(+28, 2.4, 2)` | Scale `2.4`, 27° axial tilt, 3 concentric rings + orbiting moon. |

---

## 4. Scene Graph & Part Registry (`buildMachine.ts`)

Every component in [`buildMachine()`](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/buildMachine.ts#L1227-L3412) is created via the helper `addPart(parent, meta, buildFn)`:

```mermaid
graph TD
    ROOT["build.root (THREE.Group)"]
    BASKET["refs.basketGroup (THREE.Group)<br/>Shifts Y: 0 -> +0.85 on Shift/CapsLock"]
    CARRIAGE["refs.carriageGroup (THREE.Group)<br/>Slides X: CARRIAGE_HOME_X - col * step"]

    ROOT --> BASKET
    ROOT --> CARRIAGE

    subgraph RootDirectChildren["Direct Children of root"]
        KEYS_G["key.{code} (48 Keycaps)"]
        LEVERS_G["lever.{code} (48 Key Levers)"]
        LINKS_G["link.{code} (43 Link Rods)"]
        PIVOT_ROD["frame.pivotRod"]
        UBAR["universalBar"]
        ESC_W["escapement.starWheel"]
        ESC_P["escapement.pawls"]
        ESC_B["escapement.backspacePawl"]
        BELL["carriage.bell"]
        SPOOL_L["ribbon.spoolL"]
        SPOOL_R["ribbon.spoolR"]
        VIB["vibrator"]
        RIB_MESH["ribbonSideL & ribbonSideR (Dynamic Meshes)"]
        RIB_STRIP["ribbon.strip (Metadata Node)"]
        RIB_ADV["ribbon.advance (Cross-Shaft, Spindle, Rocker)"]
        RIB_REV["ribbon.reverse (Left Spindle, Sensing Forks)"]
        FRAME_ALL["frame.chassis, frame.sidePanelL/R,<br/>frame.rearPanel, frame.apron,<br/>frame.deckPlateL/R, frame.basketCowl, frame.rearDeck"]
        SCREWS["hardware.screws (28 InstancedMesh Screws)"]
        SPRING["carriage.spring (Mainspring Drum)"]
    end

    ROOT --> KEYS_G
    ROOT --> LEVERS_G
    ROOT --> LINKS_G
    ROOT --> PIVOT_ROD
    ROOT --> UBAR
    ROOT --> ESC_W
    ROOT --> ESC_P
    ROOT --> ESC_B
    ROOT --> BELL
    ROOT --> SPOOL_L
    ROOT --> SPOOL_R
    ROOT --> VIB
    ROOT --> RIB_MESH
    ROOT --> RIB_STRIP
    ROOT --> RIB_ADV
    ROOT --> RIB_REV
    ROOT --> FRAME_ALL
    ROOT --> SCREWS
    ROOT --> SPRING

    subgraph BasketChildren["Children of basketGroup (Move with Shift)"]
        TBARS["typebar.0 .. typebar.43 (43 Keys + 1 IME)"]
        B_SEG["basket.segment (Slotted Cast-Iron Segment + 88 Comb Teeth + Wire)"]
        B_GUIDE["basket.centerGuide (Mirror-Nickel V-Guide)"]
        B_REST["basket.rest (Wool Felt Cradle Rail)"]
        SHIFT_RODS["shift.rodL & shift.rodR"]
    end

    BASKET --> TBARS
    BASKET --> B_SEG
    BASKET --> B_GUIDE
    BASKET --> B_REST
    BASKET --> SHIFT_RODS

    subgraph CarriageChildren["Children of carriageGroup (Slide with Carriage X)"]
        C_BODY["carriage.body (Rail, Bed, End-Plates, 44-Tooth Rack)"]
        PLAT["platen (Rubber Cylinder + Axle)"]
        KNOBS["platen.knobL & platen.knobR"]
        RATCH["platen.ratchet (18-Tooth Brass Wheel)"]
        RET_LEV["carriage.returnLever"]
        FEED_R["carriage.feedRollerL & R"]
        MARG_S["carriage.marginStopL & R"]
        P_TABLE["carriage.paperTable (Engraved 0-80 Scale Plate)"]
        TOP_G["carriage.topGuide (Upper Return Roller & Stanchions)"]
        PAPER_M["paper.sheet (32x128 Dynamic Vertex Mesh)"]
    end

    CARRIAGE --> C_BODY
    CARRIAGE --> PLAT
    CARRIAGE --> KNOBS
    CARRIAGE --> RATCH
    CARRIAGE --> RET_LEV
    CARRIAGE --> FEED_R
    CARRIAGE --> MARG_S
    CARRIAGE --> P_TABLE
    CARRIAGE --> TOP_G
    CARRIAGE --> PAPER_M
```

### How `addPart()` Structures Each Component
1. **`partGroup` (`THREE.Group`)**: Attached to `parent` (`root`, `basketGroup`, or `carriageGroup`). Stores the **assembled pose** (`assembled: Pose`) and **exploded pose** (`exploded: Pose = assembled + meta.offset`).
2. **`action` (`THREE.Object3D | null`)**: An inner `THREE.Group` returned by `build(partGroup)` that receives **real-time mechanical animations** (key dip, lever pitch, typebar swing, platen rotation, spool rotation, etc.).
   - **Why `partGroup` and `action` are separate**: `partGroup` is moved by the **Exploded View** interpolation (`lerpPose(part.assembled, part.exploded, progress)`), while `action` is moved by **Mechanical Physics** in `useFrame`. Because `action` is a child of `partGroup`, both transforms compose cleanly without overwriting each other!
3. **`userData.partId`**: Every child mesh inside `partGroup` has `child.userData.partId = meta.id` assigned via `partGroup.traverse()`, enabling [`PartPicker`](file:///d:/PROJECTS/Mechanical%20Typer/src/scene/PartPicker.tsx#L11-L60) to walk up the parent chain on any raycast hit and identify the exact part.
4. **Causal Graph (`upstream` / `downstream`)**: Each `Part` lists the IDs of parts that drive it (`upstream`) and parts it drives (`downstream`). Selecting a part in Inspect/Explode/Cutaway mode highlights the selected part in bright gold (`0xb08d57`), its immediate upstream/downstream neighbors in warm brass (`0x8a7a5a`), and dims all other parts to `22%` opacity ([`partHighlight.ts`](file:///d:/PROJECTS/Mechanical%20Typer/src/scene/partHighlight.ts#L8-L44)).

---

## 5. Mathematical Kinematics & Geometry Formulation

### 5.1 Keyboard Grid Layout ([`keyboardLayout.ts`](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/keyboardLayout.ts) & [`buildMachine.ts`](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/buildMachine.ts))
- **Total Keys**: `48` physical keys (`43` character keys with `typebar` indices `0..42`, plus `5` special keys: `Backspace`, `Tab`, `ShiftLeft`, `ShiftRight`, `Space` with `typebar: -1`).
- **Unicode Adapter Typebar**: Index `43` (`IME_TYPEBAR = TYPEBAR_COUNT = 43`), rendered in brass (`mats.brass`) on the far right of the basket to strike non-ASCII/IME characters when the Unicode Adapter is enabled.
- **Key Position Formula** ([`keyPosition(def)`](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/buildMachine.ts#L98-L101)):
  $$X = (\text{def.col} - 7.4) \times 1.9$$
  $$(Y, Z) = \text{ROW\_POS}[\text{def.row}]$$
  where `ROW_POS` steps downward and forward toward the typist:
  - Row 0 (Digits): `Y = 8.60, Z = 7.40`
  - Row 1 (QWERTY): `Y = 7.95, Z = 9.35`
  - Row 2 (ASDFGH): `Y = 7.35, Z = 11.30`
  - Row 3 (ZXCVBN + Shifts): `Y = 6.75, Z = 13.25`
  - Row 4 (Spacebar): `Y = 6.15, Z = 15.30`

### 5.2 Typebar Basket & True 3D Convergent Strike Kinematics ([`getBasketSlot()`](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/buildMachine.ts#L37-L92))
In a real frontstrike typewriter, all 44 typebars sit in a semi-circular segment arc yet must converge on the exact same 3D point (`PRINT_POINT = (0, 14.6, -1.46)`) without curving the steel bars. Platen solves this analytically using an **orthonormal basis per slot**:

For typebar index $i \in [0, 43]$ ($N = 44$):
1. **Normalized Slot Coordinate**:
   $$u = \frac{i - (N - 1)/2}{(N - 1)/2} \in [-1, +1], \quad \theta = u \times 70^\circ$$
2. **Pivot Point $\mathbf{P}_i$ on the Upright Segment Arc**:
   $$\mathbf{P}_i = \begin{pmatrix} 5.2 \sin\theta \\ 12.8 - 5.2 \cos\theta \\ -1.15 + 0.35(1 - \cos\theta) \end{pmatrix}$$
3. **Strike Vector $\mathbf{S}_i$ (from Pivot to Print Point)**:
   $$\mathbf{V}_{\text{strike}} = \mathbf{P}_{\text{print}} - \mathbf{P}_i, \quad L_i = \|\mathbf{V}_{\text{strike}}\|, \quad \hat{\mathbf{s}}_i = \frac{\mathbf{V}_{\text{strike}}}{L_i}$$
4. **Resting Target $\mathbf{R}_i$ (U-Shaped Felt Cradle Fan)**:
   $$\phi = u \times 62^\circ, \quad \mathbf{R}_i = \begin{pmatrix} 7.2 \sin\phi \\ 8.9 + 3.4 u^2 \\ 4.9 - 2.6 u^2 \end{pmatrix}, \quad \hat{\mathbf{r}}_i = \frac{\mathbf{R}_i - \mathbf{P}_i}{\|\mathbf{R}_i - \mathbf{P}_i\|}$$
5. **Hinge Axis $\hat{\mathbf{h}}_i$ & Swing Angle $\alpha_i$**:
   $$\hat{\mathbf{h}}_i = \frac{\hat{\mathbf{r}}_i \times \hat{\mathbf{s}}_i}{\|\hat{\mathbf{r}}_i \times \hat{\mathbf{s}}_i\|}, \quad \alpha_i = \arccos(\hat{\mathbf{r}}_i \cdot \hat{\mathbf{s}}_i)$$
6. **Local Orthonormal Basis $\mathbf{M}_i$**:
   $$\hat{\mathbf{x}}_{\text{local}} = \hat{\mathbf{h}}_i, \quad \hat{\mathbf{y}}_{\text{local}} = \hat{\mathbf{r}}_i, \quad \hat{\mathbf{z}}_{\text{local}} = \hat{\mathbf{h}}_i \times \hat{\mathbf{r}}_i$$
   - Because $\hat{\mathbf{y}}_{\text{local}}$ points along $\hat{\mathbf{r}}_i$ (the resting direction) and $\hat{\mathbf{x}}_{\text{local}}$ is the cross-product hinge axis $\hat{\mathbf{h}}_i$, **a pure local rotation around X by $+\alpha_i$ (`action.rotation.x = swing * strikeAngle`) swings every single typebar from its cradle position directly into `PRINT_POINT`!**
7. **Slug Face Alignment Counter-Rotation** ([`buildMachine.ts` L1515–L1527](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/buildMachine.ts#L1515-L1527)):
   - Even though the bar tip reaches `PRINT_POINT`, the bar's local axes are rotated by $\mathbf{M}_i \cdot \mathbf{R}_x(\alpha_i)$.
   - To ensure the flat Rectangular Type-Slug face (`slugGroup`) meets the cylindrical rubber platen completely flush and upright at the moment of impact, `buildMachine.ts` pre-multiplies the inverse of the impact rotation matrix with the target world impact basis:
     $$\mathbf{M}_{\text{slug,local}} = \left(\mathbf{M}_i \cdot \mathbf{R}_x(\alpha_i)\right)^{-1} \cdot \mathbf{M}_{\text{world,flush}}$$

### 5.3 Dual-Mode Dynamic Paper Conveyor Geometry ([`buildPaperMesh()`](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/buildMachine.ts#L1085-L1221))
The paper mesh (`paper.sheet`) is a `32 × 128` grid (`4,257` vertices) whose 3D vertex positions `(x, y, z)` and `(u, v)` texture coordinates are recomputed dynamically whenever `paperLineRef.current` or `feedMode` changes:

1. **`sheet` Mode (Open A4 Guide Path — [`samplePaperGuidePath()`](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/buildMachine.ts#L985-L1020))**:
   - Models a single `21.0 × 29.7` cm A4 sheet feeding along arc-distance $s$:
     - **Segment 1 ($s \le 10.0$)**: Slopes down the rear feed table at `TILT_ANGLE` ($\pi / 4.5 \approx 40^\circ$).
     - **Segment 2 ($10.0 < s \le 10.0 + 1.9\pi$)**: Wraps $180^\circ$ underneath the platen roller (`r = 1.9 + 0.08` clearance) from rear lip ($-\pi$) to front horizon ($0$).
     - **Segment 3 ($s > 10.0 + 1.9\pi$)**: Rises upright from the front of the platen with an $8^\circ$ (`0.14 rad`) backward tilt.
   - As `currentLine` increases, $s_{\text{top}}$ increases, physically pulling the trailing edge down the rear table and feeding the leading edge upward out of the platen.

2. **`scroll` Mode (Over-the-Top Closed Conveyor Loop — [`sampleLoopPath()`](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/buildMachine.ts#L1029-L1078))**:
   - Models an endless paper belt looping around the lower platen (`(0, 14.6, -3.4)`, $r_1 = 1.98$) and the upper return guide roller (`(0, 25.1, -4.8)`, $r_2 = 0.49$):
     - **Segment 1 ($L_1$)**: Front tangent rising from platen front horizon to top roller front.
     - **Segment 2 ($L_2 = \pi r_2$)**: $180^\circ$ arc over the top return roller.
     - **Segment 3 ($L_3$)**: Rear tangent descending from top roller rear to platen rear.
     - **Segment 4 ($L_4 = \pi r_1$)**: $180^\circ$ arc under the platen roller.
   - The 3D vertex positions stay stationary along the closed loop while the `uvV` coordinate shifts continuously (`uvV = 1.0 - scrollPhase + sStation / loopTotalLength`), synchronized with the cyclic line rendering in [`PaperTexture.repaint("scroll")`](file:///d:/PROJECTS/Mechanical%20Typer/src/document/PaperTexture.ts#L227-L269).

### 5.4 Wavy Cloth Ribbon Spline ([`updateWavyRibbon()`](file:///d:/PROJECTS/Mechanical%20Typer/src/scene/Machine.tsx#L38-L100))
- Two 36-segment ribbon meshes (`ribbonSideL` and `ribbonSideR`) span from the left and right spools `(±7.95, 13.25, 0.55)` through guide posts `(±7.55, 13.25, 0.40)` and intermediate control points into the moving vibrator tips `tipL / tipR = (±0.85, 13.65 + lift * 0.65, -1.36 - lift * 0.08)`.
- On every frame, a centripetal `THREE.CatmullRomCurve3` is evaluated across 37 stations, adding a sinusoidal cloth micro-wave (`0.025 * sin(t * PI)`) along the horizontal normal and a catenary gravity sag (`-0.035 * sin(t * PI)`) along Y.

---

## 6. Mechanical Physics, Timing & Event Lifecycle ([`machineState.ts`](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/machineState.ts))

### 6.1 Millisecond Timeline of a Single Keystroke (`Actor`)
When `machine.press(code)` is called for a character key, an `Actor` is pushed onto `machine.actors` with `start = machine.now` (or delayed if a carriage return or typebar clash is active). During `machine.update(deltaMs)`, the following mechanical events and displacement curves fire:

```mermaid
sequenceDiagram
    participant User as InputManager
    participant MS as MachineState
    participant Bus as machine.bus (Audio/UI)
    participant Doc as Manuscript & PaperTexture
    participant R3F as Machine.tsx (3D Meshes)

    User->>MS: press("KeyA") at t = 0ms
    MS->>MS: Check explode <= 0.08, pageFull, rightMargin, & Clash Window (25ms)
    MS->>Bus: emit("keyTravel", { code, kind: "char" }) -> Audio: "keyDown"
    Note over R3F: t = 0..22ms: Keycap dips (-0.32u), Lever pitches (-0.16rad)<br/>Typebar begins lifting from felt rest<br/>Vibrator lifts ribbon (0..40ms)
    MS->>Bus: t = 15ms (LINKAGE_MS): emit("linkage") -> Audio: "linkage"
    Note over R3F: t = 15..85ms: Universal Bar dips (-0.14u)<br/>Ribbon Advance Rocker pitches (-0.6rad)
    MS->>Doc: t = 70ms (IMPACT_MS): manuscript.apply(TYPE_CHAR)
    Doc->>Doc: Stamp Glyph + Overstrike + Jitter -> Repaint 300-DPI CanvasTexture
    Doc->>Bus: If col == bellCol - 1: emit("bell") -> Audio: "bell"
    MS->>Bus: t = 70ms: emit("impact") -> Audio: "impact" (hammer crack + thud)
    Note over R3F: t = 70..80ms: Typebar reaches peak 1.04x swing & contacts platen
    MS->>MS: t = 75ms (ESCAPEMENT_MS): releaseEscapement(1)
    MS->>Bus: t = 75ms: emit("escapement") -> Audio: "escapement"
    Note over R3F: t = 75..145ms: Star wheel rotates +0.35rad, Carriage slides 1 col left,<br/>Ribbon advances +0.011rad (reverses every 900 chars)
    Note over R3F: t = 85..130ms: Vibrator drops back down<br/>t = 75..140ms: Keycap & Lever return to rest
    MS->>Bus: t = 150ms (TYPEBAR_CYCLE_MS): emit("typebarRest") -> Audio: "rest"
```

### 6.2 Analytical Displacement Curves in `MachineState`

| Mechanical Motion | Method | Timing Window | Curve & 3D Transform Applied in `Machine.tsx` |
| :--- | :--- | :--- | :--- |
| **Keycap & Lever Dip** | `keyDip(code)` | `0–22ms` down (`easeOutQuad`)<br/>`22–75ms` hold (`1.0`)<br/>`75–140ms` return (`1 - easeInOutQuad`) | `cap.position.y = -dip * 0.32`<br/>`lever.rotation.x = -dip * 0.16` |
| **Typebar Swing** | `typebarSwing(i)` | `0–70ms` rise (`(0.35p + 0.65p²) * 1.04`)<br/>`70–80ms` contact (`1.04 -> 1.0`)<br/>`80–150ms` return (`1 - easeInOutQuad`) | `typebarActions[i].rotation.x = -swing * (rest - strike)` |
| **Ribbon Vibrator Lift** | `vibratorLift()` | `0–40ms` rise (`easeOutQuad`)<br/>`40–85ms` hold (`1.0`)<br/>`85–130ms` drop (`1 - easeInQuad`) | `vibratorAction.position.y = lift * 0.65`<br/>`vibratorAction.position.z = -lift * 0.08` |
| **Universal Bar Dip** | `universalBarDip()` | `15–85ms` step (`1.0`) | `universalBarAction.position.y = -dip * 0.14`<br/>`ribbonAdvanceRocker.rotation.x = -dip * 0.6` |
| **Basket Shift (Capitals)** | `basketShift` | Linearly ramps `0 <-> 1` over `120ms` when `Shift` or `CapsLock` is active | `basketGroup.position.y = basketShift * 0.85` |
| **Carriage Step** | `carriageAnim` | `70ms` (`easeOutQuad`) per character escapement release | `carriageGroup.position.x` lerps (`0.58` factor/frame) toward `CARRIAGE_HOME_X - carriageCols * dynamicCarriageStep` |
| **Carriage Return** | `returnAnim` | `620ms` (`CARRIAGE_RETURN_MS`):<br/>• `0–25%`: Return lever pulls (`0 -> 1`)<br/>• `20–70%`: Carriage flies back to `LEFT_COL = 0` (`easeInOutQuad`)<br/>• `60–100%`: Platen rolls `+1` line (`platenStep`)<br/>• `65%`: `manuscript.apply(CARRIAGE_RETURN)` commits | `returnLeverAction.rotation.x = pull * 0.55`<br/>`platenAction.rotation.x = platenRotation`<br/>`ratchetAction.rotation.x = platenRotation` |
| **Typebar Clash (Jam)** | `enqueue()` | If the same or adjacent typebar (`i ± 1`) is pressed within `CLASH_WINDOW_MS` (`25ms`), the new actor's `start` is delayed by `CLASH_DELAY_MS` (`40ms`, up to 4 iterations) and `clash` is emitted. | Staggers the colliding typebar swing, plays `"clash"` metallic sound, increments `jamTick`, and shows the clash plaque. |

### 6.3 Exploded View & Cutaway Mechanics
- **Exploded View (`explodeTarget` / `explodeCurrent` $\in [0, 1]$)**:
  - Driven in [`Machine.tsx`](file:///d:/PROJECTS/Mechanical%20Typer/src/scene/Machine.tsx#L172-L220) over a `3200ms` full duration (`1066ms` if `prefers-reduced-motion`).
  - **Safety Interlock**: Whenever `explode > EXPLODE_LOCK` (`0.08`), `machine.canType` becomes `false`, rejecting keystrokes with `reason: "exploded"` and prompting the user to reassemble the machine.
  - **Per-Part Stagger Window**: Each part has a `stagger` value $\in [0, 0.94]$. Its individual progress is `clamp01((explodeCurrent - stagger * 0.5) / 0.5)` eased with `easeInOutCubic`. Keys (`stagger: 0.0`) lift out first, followed by levers (`0.14`), link rods (`0.30`), typebars (`0.44`), basket (`0.56`), ribbon (`0.62`), carriage (`0.70`), escapement (`0.80`), outer body panels (`0.86–0.90`), and finally screws (`0.92`).
  - **Helical Screw Extraction**: The 28 assembly screws (`hardware.screws`) are rendered via a single `THREE.InstancedMesh`. During explosion, each screw translates `3.2 * progress` units along its outward normal vector `screw.n` while spinning `5.0 * progress` radians around `screw.n`!
- **Cutaway Mode (`cutaway: boolean`)**:
  - Smoothly fades `materials.enamelPanel.opacity` between `1.0` and `0.13` (disabling `depthWrite` while transparent) so all outer body panels (`sidePanelL/R`, `rearPanel`, `apron`, `deckPlateL/R`, `basketCowl`, `rearDeck`) become ghosted glass, exposing the internal linkages while still allowing full typing.

---

## 7. Materials, Lighting, Camera & Audio Subsystems

### 7.1 Procedural PBR Materials ([`Materials.ts`](file:///d:/PROJECTS/Mechanical%20Typer/src/scene/Materials.ts))
All 15 materials in `MachineMaterials` use deterministic procedural `CanvasTexture` diffuse, normal, and roughness maps (seeded via `makePRNG(seed)`):
- **`enamel` & `enamelPanel` (`MeshPhysicalMaterial`)**: 1930s wrinkle/crinkle hammertone normal map (1,800 dimples + grain noise) + clearcoat (`0.16` base, up to `0.57` with reflections enabled). Supports 5 themes (`midnight`, `olive`, `burgundy`, `turquoise`, `silver`).
- **`castIron` (`MeshStandardMaterial`)**: Pitted sand-cast iron normal map (`repeat: 18x18`).
- **`nickel` (`MeshStandardMaterial`)**: Linear brushed metal diffuse, anisotropic normal map, and roughness map (`metalness: 0.90`).
- **`screw` (`MeshStandardMaterial`)**: Radial lathe machining marks + deep dark screwdriver slot diffuse & normal slope map.
- **`steelDark` (`MeshStandardMaterial`)**: Cold-rolled gunmetal steel for levers, typebars, and internal shafts.
- **`brass` & `bellMetal` (`MeshStandardMaterial`)**: Warm machined brass (`0xb58f44` / `0xc49b4c`) for star wheel, bushings, nuts, and bell dome.
- **`keyRim` & `keyTop`**: Bakelite/celluloid dark key rim (`0x1c1c1c`) and bone-ivory key top (`0xe6deca`).
- **`rubber`**: Microporous vulcanized matte rubber (`roughness: 0.97`) for platen cylinder, feed rollers, and chassis feet.
- **`ribbon`**: Woven fabric checkerboard diffuse + normal map (`DoubleSide`).
- **`felt` & `wood`**: Pressed wool felt (`0x2b221d`) for the typebar rest and procedural wood grain for the `110 × 2.4 × 64` desk.

### 7.2 Dual-Source Studio & Banker's Lamp Lighting ([`Lighting.tsx`](file:///d:/PROJECTS/Mechanical%20Typer/src/scene/Lighting.tsx))
1. **Environment Reflections**: Optional `<Environment preset="city" />` HDR map toggled by `reflectionsEnabled` and scaled by `reflectionIntensity` (`0–2.0`). When disabled, `scene.environment` is explicitly nulled and all material `envMapIntensity` values drop to `0` for a pure matte finish.
2. **Studio Lighting Rig** (scaled by `lightIntensity`, tinted by `lightWarmth`):
   - `ambientLight` (`0.55 * effectiveStudio`)
   - Main Key `spotLight` at `[24, 24, 28]` (`1050 * effectiveStudio`)
   - Overhead `directionalLight` at `[12, 24, 16]` (`2.2 * effectiveStudio`)
   - Cool Rim `directionalLight` at `[-18, 18, -24]` (`1.2 * effectiveStudio`, `0xa9bed8`)
   - Front Fill `pointLight` at `[0, 22, 20]` (`85 * effectiveStudio`)
3. **Banker's Desk Lamp** (scaled by `deskLampIntensity`, tinted by `deskLampWarmth`):
   - Shadow-casting `spotLight` (`1024×1024` shadow map, `bias: -0.0002`) + local `pointLight` at `[-14.8, 24.9, 2.5]` inside the physical cone shade of the 3D lamp on the left side of the desk.

### 7.3 Camera Modes & Part Focus ([`CameraController.tsx`](file:///d:/PROJECTS/Mechanical%20Typer/src/scene/CameraController.tsx))
Four preset camera modes smoothly lerp both `camera.position` and `OrbitControls.target`:
- **`write`**: `pos: (0, 25.5, 31.0)`, `target: (0, 14.0, 0.0)` — Typist's natural downward angle. Rotation/pan locked; zoom enabled.
- **`paper`**: `pos: (0, 19.0, 14.0)`, `target: (0, 15.2, -1.8)` — Close-up on the active typing line.
- **`mechanism`**: `pos: (8.5, 14.0, 14.5)`, `target: (0, 11.8, -1.0)` — Angled view into the typebar basket and vibrator.
- **`inspect`**: `pos: (30.0, 22.0, 34.0)`, `target: (0, 9.5, 1.2)` — Full 360° free orbit and pan enabled (`minDistance: 12`, `maxDistance: 85`, `maxPolarAngle: 1.42`).
- **Auto-Framing Selected Parts**: When `selectedPart` changes outside `write` mode, `CameraController` computes the world `THREE.Box3` of `part.partGroup` and glides the camera to `center + direction * max(14, boxSize * 2.2)`.

---

## 8. Document Engine, Biometric Telemetry & Steganography

### 8.1 Manuscript & Live 300-DPI Paper Texture ([`Manuscript.ts`](file:///d:/PROJECTS/Mechanical%20Typer/src/document/Manuscript.ts), [`PaperTexture.ts`](file:///d:/PROJECTS/Mechanical%20Typer/src/document/PaperTexture.ts))
- **Overstrike Authenticity**: Typing into an occupied `(page, line, col)` cell does not overwrite the cell—it appends the previous character to `glyph.history`, increments `overstrikeCount`, boosts `inkOpacity`, and increases positional `(xJitter, yJitter)` seeded deterministically via `FNV-1a + murmur` ([`glyphVariation()`](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/constants.ts#L81-L95)).
- **Dynamic Pitch & Line Spacing**: Changing font family (`Courier Prime`, `Special Elite`, `Cutive Mono`, `IBM Plex Mono`, `Space Mono`, `DM Mono`), font size (`42px–66px`), or letter/line spacing dynamically recalculates `activeCellWidth`, `activeLineHeight`, `rightMargin`, `bellCol`, `maxLines`, and the 3D carriage step (`dynamicCarriageStep = cellWidthPx * (21.0 / 2480)`), while preserving each existing glyph's recorded style!

### 8.2 Biometric Keystroke Ledger ([`KeystrokeLedger.ts`](file:///d:/PROJECTS/Mechanical%20Typer/src/recorder/KeystrokeLedger.ts))
- Records every press, space, backspace, return, new sheet, undo, and redo with millisecond relative timestamp `t` and inter-keystroke interval `iki` (filtering thought pauses $\ge 1200\text{ ms}$ separately).
- Computes **Shannon Entropy** across 5 IKI distribution buckets (`<120ms`, `120–220ms`, `220–350ms`, `350–550ms`, `550–1200ms`) normalized by $\log_2(5) \approx 2.32$, standard deviation, burst/average WPM, and signs a JSON `AuthorshipCertificate` with three chained `SHA-256` digests (`sha256TextHash`, `telemetryDigest`, and `masterVerificationHash`).

### 8.3 Zero-Width Steganographic Ownership Seal ([`SteganographyEncoder.ts`](file:///d:/PROJECTS/Mechanical%20Typer/src/steganography/SteganographyEncoder.ts))
- Serializes an `OwnershipPayload` (protocol, author, title, timestamp, `sha256TextHash`, `keystrokeEntropyScore`, word/char counts, and top-50 significant word tokens) into binary and encodes it into invisible zero-width Unicode characters:
  - Start marker: `\uFEFF` (BOM)
  - Bit `0`: `\u200B` (Zero-Width Space)
  - Bit `1`: `\u200C` (Zero-Width Non-Joiner)
  - End marker: `\u2060` (Word Joiner)
- Injected automatically into exported `.pdf`, `.docx`, `.html`, `.md`, and `.txt` files right after the first word.
- [`verifyAndExtractOwnership()`](file:///d:/PROJECTS/Mechanical%20Typer/src/steganography/SteganographyEncoder.ts#L154-L327) extracts the zero-width payload from pasted text or uploaded `.txt/.md/.docx/.pdf/.json` files, checks the SHA-256 hash for exact integrity, and uses the embedded 50-token sample to compute exact **Original Retention %** vs **Post-Draft Modification %** if the text was edited after export.

---

## 9. Developer Guide: How to Edit, Improve, or Expand the Machine

### Scenario A: Adding a New 3D Part to the Typewriter
1. Open [`src/machine/buildMachine.ts`](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/buildMachine.ts).
2. Decide which parent group the part belongs to:
   - `root`: Stationary on the main frame (or has its own custom animation ref).
   - `basketGroup`: Moves up `+0.85` units when `Shift` or `CapsLock` is engaged.
   - `carriageGroup`: Slides horizontally along `X` with the carriage as the user types.
3. Call `addPart(parentGroup, meta, (group) => { ... })`:
   ```ts
   const { action } = addPart(
     carriageGroup,
     {
       id: "carriage.paperBail",
       label: "Paper bail bar",
       fn: "Spring-loaded chrome bar holding the sheet tight against the platen",
       system: "carriage",
       stagger: 0.76,
       offset: { py: 3.0, pz: 1.5 }, // Exploded view displacement
       parentId: "carriage.body",
       upstream: ["carriage.body"],
       downstream: ["paper.sheet"],
     },
     (group) => {
       group.position.set(0, PLATEN.y + 1.5, PLATEN.z + 1.8);
       const inner = new THREE.Group();
       group.add(inner);
       // Add meshes to `inner` (if animated) or `group` (if static)
       return inner; // Becomes `action`
     },
   );
   ```
4. If the part needs real-time animation, add its `action` to `MachineRefs` in `buildMachine.ts` and update its `position`/`rotation` inside the `useFrame` loop in [`src/scene/Machine.tsx`](file:///d:/PROJECTS/Mechanical%20Typer/src/scene/Machine.tsx#L165-L336).

### Scenario B: Adding or Modifying Keys / Keyboard Layout
1. Open [`src/machine/keyboardLayout.ts`](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/keyboardLayout.ts).
2. To add a character key, add a tuple `[code, lower, upper, row, col]` to `CHARACTER_ROWS`.
   - `TYPEBAR_COUNT` and `IME_TYPEBAR` automatically increment!
   - [`getBasketSlot()`](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/buildMachine.ts#L37-L92) automatically recalculates the fan angles, comb teeth, fulcrum wire, keycap, key lever, link rod, and typebar for the new count.

### Scenario C: Adding a New Chassis Finish Theme
1. Add the theme ID to `MachineTheme` and `THEME_COLORS` in [`src/scene/Materials.ts`](file:///d:/PROJECTS/Mechanical%20Typer/src/scene/Materials.ts#L4-L12).
2. Add the swatch entry to `THEMES` in [`src/ui/CustomizeDrawer.tsx`](file:///d:/PROJECTS/Mechanical%20Typer/src/ui/CustomizeDrawer.tsx#L4-L10).

### Scenario D: Tuning Mechanical Feel & Sound
- **Speed / Weight of Strike**: Adjust `IMPACT_MS` (`70ms`) and `TYPEBAR_CYCLE_MS` (`150ms`) in [`src/machine/constants.ts`](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/constants.ts#L9-L16), and the corresponding easing breakpoints in `keyDip()`, `typebarSwing()`, and `vibratorLift()` in [`src/machine/machineState.ts`](file:///d:/PROJECTS/Mechanical%20Typer/src/machine/machineState.ts#L515-L569).
- **Acoustic Timbre**: Adjust the filter frequencies, Q-factors, and oscillator envelopes in [`MechanicalAudio.play()`](file:///d:/PROJECTS/Mechanical%20Typer/src/audio/MechanicalAudio.ts#L164-L260).
