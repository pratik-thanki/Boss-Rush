
import React, { useState } from 'react';
import { GameCanvas } from './components/GameCanvas';
import { generateBossProfile, generateBossSprite } from './services/geminiService';
import { BossData, GameState } from './types';

const App: React.FC = () => {
  const [gameState, setGameState] = useState<GameState>(GameState.MENU);
  const [bossData, setBossData] = useState<BossData | null>(null);
  const [loadingStep, setLoadingStep] = useState<string>('');
  // Damage report is now handled internally in GameCanvas for the realtime HUD, 
  // or we can keep it here if we want a post-game screen.
  // For simplicity in the new .io layout, we'll let GameCanvas manage the live leaderboard display.
  const [error, setError] = useState<string | null>(null);

  const startNewGame = async () => {
    setGameState(GameState.GENERATING);
    setError(null);
    try {
      setLoadingStep("Summoning Boss Logic...");
      const data = await generateBossProfile();
      
      setLoadingStep("Materializing Boss Visage...");
      try {
          const spriteUrl = await generateBossSprite(data.visualDescription);
          data.spriteUrl = spriteUrl;
      } catch (e) {
          console.warn("Sprite generation failed, using fallback shape.", e);
      }

      setBossData(data);
      setGameState(GameState.PLAYING);
    } catch (err: any) {
      console.error(err);
      setError("Failed to summon boss: " + (err.message || "Unknown error"));
      setGameState(GameState.MENU);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 overflow-hidden font-sans select-none">
      
      {/* MENU SCREEN */}
      {gameState === GameState.MENU && (
        <div className="absolute inset-0 flex items-center justify-center z-50 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-black">
          <div className="max-w-md w-full bg-slate-900/90 backdrop-blur border border-slate-700 p-8 rounded-xl shadow-2xl text-center">
            <h1 className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-purple-400 to-pink-500 mb-2 filter drop-shadow-lg">
              BOSS RUSH .IO
            </h1>
            <p className="text-slate-400 mb-8 text-lg">PvP . PvE . Grow . Survive</p>
            
            {error && (
              <div className="bg-red-900/50 border border-red-500 text-red-200 p-3 rounded mb-4 text-sm">
                {error}
              </div>
            )}

            <div className="space-y-6">
               <div className="text-left bg-slate-800/80 p-5 rounded-lg border border-slate-700 text-slate-300 shadow-inner">
                  <p className="font-bold text-white mb-2">Controls:</p>
                  <ul className="list-disc pl-5 space-y-2 text-sm">
                      <li>Follow the <strong>Tutorial</strong> prompts in-game!</li>
                      <li>Hunt other players to <strong>Level Up</strong>.</li>
                      <li>Survive the <strong>AI Boss</strong> attacks.</li>
                  </ul>
               </div>

              <button 
                onClick={startNewGame}
                className="w-full py-4 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xl rounded-lg transition-all transform hover:scale-105 shadow-xl shadow-indigo-500/20 border-t border-white/10"
              >
                ENTER ARENA
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GENERATING SCREEN */}
      {gameState === GameState.GENERATING && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black z-50">
          <div className="w-20 h-20 border-4 border-t-purple-500 border-r-transparent border-b-purple-500 border-l-transparent rounded-full animate-spin mb-6"></div>
          <h2 className="text-3xl font-bold text-white mb-2 tracking-wider animate-pulse">{loadingStep}</h2>
          <p className="text-slate-500">Generating unique boss assets...</p>
        </div>
      )}

      {/* GAMEPLAY CONTAINER */}
      {(gameState === GameState.PLAYING || gameState === GameState.VICTORY || gameState === GameState.GAME_OVER) && bossData && (
        <GameCanvas 
          bossData={bossData} 
          gameState={gameState} 
          setGameState={setGameState}
          onPlayerDeath={() => setGameState(GameState.GAME_OVER)}
        />
      )}
    </div>
  );
};

export default App;
