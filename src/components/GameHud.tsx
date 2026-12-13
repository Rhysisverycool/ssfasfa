import { BUILD_PIECES, type BuildPieceType } from '../game/building';
import type { FishingHudSnapshot, GameState } from './AeroCanvas';

interface GameHudProps {
  gameState: GameState;
  contextError: boolean;
  buildMode: boolean;
  nearDolphin: boolean;
  ridingDolphin: boolean;
  fishingHud: FishingHudSnapshot;
  selectedPiece: BuildPieceType;
  buildRotY: number;
  builtCount: number;
  onToggleBuildMode: () => void;
  onToggleFishing: () => void;
  onToggleRideDolphin: () => void;
  onSelectPiece: (piece: BuildPieceType) => void;
  onRotatePiece: () => void;
  onPlacePiece: () => void;
  onDeletePiece: () => void;
  onClearHouse: () => void;
  onResume: () => void;
  onRestart: () => void;
}

export function GameHud({
  gameState,
  contextError,
  buildMode,
  nearDolphin,
  ridingDolphin,
  fishingHud,
  selectedPiece,
  buildRotY,
  builtCount,
  onToggleBuildMode,
  onToggleFishing,
  onToggleRideDolphin,
  onSelectPiece,
  onRotatePiece,
  onPlacePiece,
  onDeletePiece,
  onClearHouse,
  onResume,
  onRestart,
}: GameHudProps) {
  if (contextError) {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#dff4ff] p-6">
        <div className="max-w-md rounded-2xl border border-[#7dd3fc] bg-white p-8 text-center shadow-lg">
          <h1 className="font-display text-2xl font-bold text-[#0b2538]">
            3D Viewport Unavailable
          </h1>
          <p className="mt-2 text-sm text-[#355c78]">
            WebGL rendering is unavailable or lost in this browser session. Reload the page to reinitialize the 3D scene.
          </p>
        </div>
      </div>
    );
  }

  if (gameState === 'paused') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-[rgba(12,74,110,0.28)] p-6">
        <div className="w-full max-w-sm rounded-3xl border border-white/95 bg-[rgba(248,253,255,0.96)] p-7 shadow-[0_28px_64px_-16px_rgba(7,89,133,0.34)]">
          <h2 className="font-display text-2xl font-bold text-[#082f49]">
            Paused
          </h2>
          <p className="mt-1.5 text-xs font-medium text-[#355c78]">
            WASD Move · Space Jump / Leap · Shift Sprint · G Fish · F Ride Dolphin · Drag / Q E Orbit · Scroll Zoom · B Build · Esc Pause
          </p>

          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              onClick={onResume}
              className="flex-1 rounded-2xl border border-[#0369a1] bg-[#0ea5e9] px-5 py-3 font-display text-sm font-semibold text-white hover:bg-[#0284c7] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Resume
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="rounded-2xl border border-[#bae6fd] bg-white px-4 py-3 text-sm font-semibold text-[#075985] hover:border-[#38bdf8] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reset
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!buildMode) {
    const tensionPct = Math.min(100, Math.round(fishingHud.tension * 100));
    const progressPct = Math.min(100, Math.round(fishingHud.reelProgress * 100));
    const showFishingBar = fishingHud.equipped && !ridingDolphin;

    return (
      <>
        {fishingHud.bannerActive && fishingHud.lastCatch && (
          <div
            data-testid="fish-catch-banner"
            className="pointer-events-none fixed top-5 left-1/2 z-20 -translate-x-1/2"
          >
            <div className="flex items-center gap-3 rounded-2xl border border-white/95 bg-[rgba(248,253,255,0.95)] px-4 py-2.5 shadow-[0_16px_36px_-10px_rgba(7,89,133,0.32)]">
              <span className="font-display text-sm font-bold text-[#082f49]">
                {fishingHud.lastCatch.name}
              </span>
              <span className="text-xs font-semibold text-[#0284c7]">
                {fishingHud.lastCatch.sizeCm} cm
              </span>
              <span className="text-xs font-medium text-[#355c78]">
                {fishingHud.lastCatch.rarity}
              </span>
              {fishingHud.lastCatch.isNewRecord && (
                <span className="rounded-lg bg-[#ecfeff] px-2 py-0.5 text-[11px] font-bold text-[#0369a1]">
                  New Record
                </span>
              )}
            </div>
          </div>
        )}

        {(nearDolphin || ridingDolphin || showFishingBar) && (
          <div
            className="pointer-events-none fixed bottom-5 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2"
            onPointerDown={(e) => e.stopPropagation()}
          >
            {showFishingBar && (
              <div
                data-testid="fishing-hud-bar"
                className={
                  fishingHud.phase === 'biting'
                    ? 'pointer-events-auto rounded-2xl border border-[#fb923c] bg-[rgba(255,247,237,0.96)] px-4 py-2 text-xs font-bold text-[#9a3412] shadow-[0_14px_32px_-8px_rgba(234,88,12,0.34)]'
                    : 'pointer-events-auto rounded-2xl border border-white/95 bg-[rgba(248,253,255,0.94)] px-4 py-2 text-xs font-semibold text-[#082f49] shadow-[0_14px_32px_-8px_rgba(7,89,133,0.3)]'
                }
              >
                {fishingHud.phase === 'idle' && (
                  <span>
                    Aim water · Click or Space to Cast
                    {fishingHud.totalCaught > 0 ? ` · Caught ${fishingHud.totalCaught}` : ''}
                  </span>
                )}
                {(fishingHud.phase === 'casting' || fishingHud.phase === 'waiting') && (
                  <span>Bobber out · Wait for splash (Click / Space to reel in)</span>
                )}
                {fishingHud.phase === 'biting' && (
                  <span>BITE! Click or Space to Hook!</span>
                )}
                {fishingHud.phase === 'reeling' && (
                  <div className="flex min-w-[230px] flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-3 text-[11px] font-bold text-[#082f49]">
                      <span>Hold Click or Space to Reel!</span>
                      <span className="text-[#0284c7]">{progressPct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#e0f2fe]">
                      <div
                        className="h-full rounded-full bg-[#0ea5e9] transition-[width] duration-75"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#475569]">
                        Tension
                      </span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#e2e8f0]">
                        <div
                          className={
                            tensionPct > 76
                              ? 'h-full rounded-full bg-[#f97316] transition-[width] duration-75'
                              : 'h-full rounded-full bg-[#10b981] transition-[width] duration-75'
                          }
                          style={{ width: `${tensionPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )}
                {fishingHud.phase === 'caught' && (
                  <span className="text-[#0284c7]">Catch landed! Click or Space to continue</span>
                )}
              </div>
            )}

            {(nearDolphin || ridingDolphin) && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="ride-dolphin-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleRideDolphin();
                }}
                className={
                  ridingDolphin
                    ? 'pointer-events-auto rounded-xl border border-[#0284c7] bg-[#0ea5e9] px-4 py-2 text-xs font-semibold text-white shadow-[0_12px_28px_-8px_rgba(2,132,199,0.42)] hover:bg-[#0284c7] whitespace-nowrap cursor-pointer'
                    : 'pointer-events-auto rounded-xl border border-white/95 bg-[rgba(248,253,255,0.94)] px-4 py-2 text-xs font-semibold text-[#082f49] shadow-[0_12px_28px_-8px_rgba(7,89,133,0.3)] hover:bg-white whitespace-nowrap cursor-pointer'
                }
              >
                {ridingDolphin ? '[F] Dismount Dolphin · Space Leap' : '[F] Ride Dolphin'}
              </button>
            )}
          </div>
        )}

        <div
          className="pointer-events-none fixed bottom-5 right-5 z-20 flex items-center gap-2"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            tabIndex={-1}
            data-testid="toggle-fishing-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleFishing();
            }}
            className={
              fishingHud.equipped
                ? 'pointer-events-auto rounded-xl border border-[#0284c7] bg-[#0ea5e9] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_10px_28px_-8px_rgba(2,132,199,0.4)] hover:bg-[#0284c7] whitespace-nowrap cursor-pointer'
                : 'pointer-events-auto rounded-xl border border-white/95 bg-[rgba(248,253,255,0.92)] px-3.5 py-2 text-xs font-semibold text-[#082f49] shadow-[0_10px_28px_-8px_rgba(7,89,133,0.28)] hover:bg-white whitespace-nowrap cursor-pointer'
            }
          >
            [G] Fish{fishingHud.totalCaught > 0 ? ` (${fishingHud.totalCaught})` : ''}
          </button>
          <button
            type="button"
            tabIndex={-1}
            data-testid="toggle-build-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleBuildMode();
            }}
            className="pointer-events-auto rounded-xl border border-white/95 bg-[rgba(248,253,255,0.92)] px-3.5 py-2 text-xs font-semibold text-[#082f49] shadow-[0_10px_28px_-8px_rgba(7,89,133,0.28)] hover:bg-white whitespace-nowrap cursor-pointer"
          >
            [B] Build
          </button>
        </div>
      </>
    );
  }

  const angleDeg = Math.round(((buildRotY * 180) / Math.PI) % 360);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex flex-col items-center gap-2 px-4"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-white/95 bg-[rgba(248,253,255,0.95)] px-3 py-2 shadow-[0_18px_40px_-12px_rgba(7,89,133,0.32)]">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onPlacePiece();
          }}
          className="rounded-xl border border-[#0284c7] bg-[#0ea5e9] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0284c7] whitespace-nowrap cursor-pointer"
        >
          Left-Click Place
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onRotatePiece();
          }}
          className="rounded-xl border border-[#bae6fd] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#075985] hover:border-[#38bdf8] whitespace-nowrap cursor-pointer"
        >
          Rotate [F] {angleDeg}°
        </button>
        <button
          type="button"
          tabIndex={-1}
          disabled={builtCount === 0}
          onClick={(e) => {
            e.currentTarget.blur();
            onDeletePiece();
          }}
          className="rounded-xl border border-[#bae6fd] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#075985] hover:border-[#38bdf8] disabled:opacity-45 whitespace-nowrap cursor-pointer"
        >
          Right-Click / [X] Delete
        </button>
        {builtCount > 0 && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onClearHouse();
            }}
            className="rounded-xl border border-[#fecaca] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#b91c1c] hover:bg-[#fef2f2] whitespace-nowrap cursor-pointer"
          >
            Clear ({builtCount})
          </button>
        )}
        <button
          type="button"
          tabIndex={-1}
          data-testid="close-build-btn"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleBuildMode();
          }}
          className="rounded-xl border border-[#7dd3fc] bg-[#e0f2fe] px-2.5 py-1.5 text-xs font-semibold text-[#082f49] hover:bg-[#bae6fd] whitespace-nowrap cursor-pointer"
        >
          Done [B]
        </button>
      </div>

      <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-white/95 bg-[rgba(248,253,255,0.95)] p-2 shadow-[0_22px_48px_-14px_rgba(7,89,133,0.34)]">
        {BUILD_PIECES.map((piece) => {
          const active = piece.type === selectedPiece;
          return (
            <button
              key={piece.type}
              type="button"
              tabIndex={-1}
              data-testid={`piece-${piece.type}`}
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectPiece(piece.type);
              }}
              className={
                active
                  ? 'rounded-xl border border-[#0284c7] bg-[#0ea5e9] px-3 py-1.5 text-xs font-semibold text-white shadow-sm whitespace-nowrap cursor-pointer'
                  : 'rounded-xl border border-[#bae6fd] bg-white/90 px-3 py-1.5 text-xs font-semibold text-[#0c4a6e] hover:border-[#38bdf8] hover:bg-white whitespace-nowrap cursor-pointer'
              }
            >
              [{piece.hotkey}] {piece.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
