import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AeroCanvas,
  type AeroCanvasActions,
  type FishingHudSnapshot,
  type GameState,
} from './components/AeroCanvas';
import { GameHud } from './components/GameHud';
import {
  BUILD_PIECES,
  loadSavedHouse,
  type BuildPieceType,
} from './game/building';
import { loadFishingSave } from './game/fishing';
import { CHARACTER_THEMES, type CharacterTheme } from './game/worldData';

export default function App() {
  const [gameState, setGameState] = useState<GameState>('playing');
  const [themeId, setThemeId] = useState<CharacterTheme['id']>('aqua');
  const [muted, setMuted] = useState(false);
  const [contextError, setContextError] = useState(false);

  const [buildMode, setBuildMode] = useState(false);
  const [fishingEquipped, setFishingEquipped] = useState(false);
  const [fishingHud, setFishingHud] = useState<FishingHudSnapshot>(() => ({
    equipped: false,
    phase: 'idle',
    totalCaught: loadFishingSave().totalCaught,
    reelProgress: 0,
    tension: 0,
    lastCatch: null,
    bannerActive: false,
  }));
  const [selectedPiece, setSelectedPiece] = useState<BuildPieceType>('plankFloor');
  const [buildRotY, setBuildRotY] = useState(0);
  const [builtCount, setBuiltCount] = useState(() => loadSavedHouse().length);
  const [nearDolphin, setNearDolphin] = useState(false);
  const [ridingDolphin, setRidingDolphin] = useState(false);

  const actionsRef = useRef<AeroCanvasActions | null>(null);

  useEffect(() => {
    document.body.dataset.state = gameState;
  }, [gameState]);

  useEffect(() => {
    document.body.dataset.buildMode = buildMode ? 'on' : 'off';
  }, [buildMode]);

  useEffect(() => {
    document.body.dataset.builtCount = String(builtCount);
  }, [builtCount]);

  useEffect(() => {
    document.body.dataset.nearDolphin = nearDolphin ? 'yes' : 'no';
    document.body.dataset.ridingDolphin = ridingDolphin ? 'on' : 'off';
  }, [nearDolphin, ridingDolphin]);

  useEffect(() => {
    document.body.dataset.fishing = fishingEquipped ? fishingHud.phase : 'off';
    document.body.dataset.caughtCount = String(fishingHud.totalCaught);
  }, [fishingEquipped, fishingHud.phase, fishingHud.totalCaught]);

  const handleResume = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setGameState('playing');
  }, []);

  const handleRestart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    actionsRef.current?.resetRun();
    setGameState('playing');
  }, []);

  const handleResetCamera = useCallback(() => {
    actionsRef.current?.resetCamera();
  }, []);

  const handleToggleBuildMode = useCallback(() => {
    setBuildMode((prev) => {
      const next = !prev;
      if (next) {
        setFishingEquipped(false);
      }
      return next;
    });
  }, []);

  const handleToggleFishing = useCallback(() => {
    setFishingEquipped((prev) => {
      const next = !prev;
      if (next) {
        setBuildMode(false);
      }
      return next;
    });
  }, []);

  const handleRotatePiece = useCallback(() => {
    setBuildRotY((prev) => (prev + Math.PI / 4) % (Math.PI * 2));
  }, []);

  const handlePlacePiece = useCallback(() => {
    actionsRef.current?.placePiece();
  }, []);

  const handleDeletePiece = useCallback(() => {
    actionsRef.current?.removeLastOrNearestPiece();
  }, []);

  const handleClearHouse = useCallback(() => {
    actionsRef.current?.clearHouse();
  }, []);

  const handleToggleRideDolphin = useCallback(() => {
    actionsRef.current?.toggleRideDolphin();
  }, []);

  const handleDolphinRideChange = useCallback((near: boolean, riding: boolean) => {
    setNearDolphin(near);
    setRidingDolphin(riding);
  }, []);

  // Keyboard conveniences (Esc/P Pause, B Build House, G Fish, F Ride Dolphin / Rotate, X Delete, Enter Place, 1-= Pieces)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        setGameState((prev) => (prev === 'playing' ? 'paused' : 'playing'));
        return;
      }

      if (e.code === 'KeyM') {
        setMuted((prev) => !prev);
        return;
      }

      if (gameState !== 'playing') return;

      if (e.code === 'KeyB') {
        e.preventDefault();
        handleToggleBuildMode();
      } else if (e.code === 'KeyG') {
        e.preventDefault();
        handleToggleFishing();
      } else if (e.code === 'KeyR') {
        handleRestart();
      } else if (e.code === 'KeyC') {
        handleResetCamera();
      } else if (!buildMode && e.code === 'KeyF') {
        e.preventDefault();
        handleToggleRideDolphin();
      } else if (buildMode && e.code === 'KeyF') {
        e.preventDefault();
        handleRotatePiece();
      } else if (buildMode && (e.code === 'KeyX' || e.code === 'Backspace')) {
        e.preventDefault();
        handleDeletePiece();
      } else if (buildMode && e.code === 'Enter') {
        e.preventDefault();
        handlePlacePiece();
      } else if (buildMode && e.code === 'Minus') {
        e.preventDefault();
        if (BUILD_PIECES[10]) setSelectedPiece(BUILD_PIECES[10].type);
      } else if (buildMode && e.code === 'Equal') {
        e.preventDefault();
        if (BUILD_PIECES[11]) setSelectedPiece(BUILD_PIECES[11].type);
      } else if (e.code.startsWith('Digit')) {
        const digit = Number(e.code.slice(5));
        const idx = digit === 0 ? 9 : digit - 1;
        if (buildMode) {
          if (idx >= 0 && idx < BUILD_PIECES.length) {
            setSelectedPiece(BUILD_PIECES[idx].type);
          }
        } else if (idx >= 0 && idx < CHARACTER_THEMES.length) {
          setThemeId(CHARACTER_THEMES[idx].id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    gameState,
    buildMode,
    handleToggleBuildMode,
    handleToggleFishing,
    handleRestart,
    handleResetCamera,
    handleToggleRideDolphin,
    handleRotatePiece,
    handleDeletePiece,
    handlePlacePiece,
  ]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#cbeeff]">
      <AeroCanvas
        gameState={gameState}
        themeId={themeId}
        muted={muted}
        buildMode={buildMode}
        fishingEquipped={fishingEquipped}
        selectedPiece={selectedPiece}
        buildRotY={buildRotY}
        onBuiltCountChange={setBuiltCount}
        onDolphinRideChange={handleDolphinRideChange}
        onFishingStateChange={setFishingHud}
        onContextError={setContextError}
        actionsRef={actionsRef}
      />

      <GameHud
        gameState={gameState}
        contextError={contextError}
        buildMode={buildMode}
        nearDolphin={nearDolphin}
        ridingDolphin={ridingDolphin}
        fishingHud={fishingHud}
        selectedPiece={selectedPiece}
        buildRotY={buildRotY}
        builtCount={builtCount}
        onToggleBuildMode={handleToggleBuildMode}
        onToggleFishing={handleToggleFishing}
        onToggleRideDolphin={handleToggleRideDolphin}
        onSelectPiece={setSelectedPiece}
        onRotatePiece={handleRotatePiece}
        onPlacePiece={handlePlacePiece}
        onDeletePiece={handleDeletePiece}
        onClearHouse={handleClearHouse}
        onResume={handleResume}
        onRestart={handleRestart}
      />
    </main>
  );
}
