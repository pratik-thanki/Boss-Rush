
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { BossData, GameState, Player, Projectile, Entity, AttackType, Particle, FloatingText, PowerUp, PowerUpType } from '../types';

interface GameCanvasProps {
  bossData: BossData;
  gameState: GameState;
  setGameState: (state: GameState) => void;
  onPlayerDeath: () => void;
}

// World Settings
const WORLD_WIDTH = 3000;
const WORLD_HEIGHT = 3000;
const PLAYER_START_HP = 100;
const BASE_PLAYER_SIZE = 20;
const MAX_PLAYER_SIZE = 60;
const BOT_COUNT = 15; 
const DASH_COOLDOWN = 1000;
const DASH_DURATION = 150;

// Power Up Settings
const MAX_POWERUPS = 20;
const POWERUP_RADIUS = 15;
const POWERUP_EFFECT_DURATION = 5000; // 5 seconds duration for effects
const POWERUP_DESPAWN_TIME = 15000;   // 15 seconds before despawn

// Balance Constants - Slower pace for easier entry
const PLAYER_BASE_SPEED = 4.5;
const BOT_BASE_SPEED = 2.5;
const DASH_SPEED = 18;
const PROJECTILE_SPEED = 10;
const BOSS_SPEED_MULT = 0.8; // Scale down generated boss speed

export const GameCanvas: React.FC<GameCanvasProps> = ({ 
  bossData, 
  gameState, 
  setGameState, 
  onPlayerDeath
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef<number>(0);
  
  // Viewport State
  const [viewport, setViewport] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [damageReport, setDamageReport] = useState<{ [key: string]: number }>({});
  
  // Game State Refs
  const playerRef = useRef<Player>({
    id: 'player-1', name: 'YOU', x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 + 600, radius: BASE_PLAYER_SIZE, 
    color: '#3b82f6', vx: 0, vy: 0, hp: PLAYER_START_HP, maxHp: PLAYER_START_HP, isBot: false, score: 0, kills: 0, dashCooldown: 0,
    speedTimer: 0, damageTimer: 0, shieldTimer: 0
  });
  
  const botsRef = useRef<Player[]>([]);
  const bossRef = useRef<Entity & { currentAttackIndex: number, attackTimer: number, state: 'IDLE' | 'ATTACKING' }>({
    x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2, radius: 120, color: '#ef4444', 
    vx: 0, vy: 0, hp: bossData.maxHp, maxHp: bossData.maxHp,
    currentAttackIndex: 0, attackTimer: 0, state: 'IDLE'
  });
  
  const projectilesRef = useRef<Projectile[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const floatingTextsRef = useRef<FloatingText[]>([]);
  const powerUpsRef = useRef<PowerUp[]>([]);
  const tutorialRef = useRef({ move: false, shoot: false, dash: false });
  
  // Camera State
  const cameraRef = useRef({ x: 0, y: 0 });
  
  const keysRef = useRef<{ [key: string]: boolean }>({});
  const mouseRef = useRef<{ x: number, y: number, down: boolean }>({ x: 0, y: 0, down: false });
  const bossImageRef = useRef<HTMLImageElement | null>(null);
  const dashRef = useRef<{active: boolean, timer: number, vx: number, vy: number}>({ active: false, timer: 0, vx: 0, vy: 0 });

  // --- Initialization ---

  // Resize Handler
  useEffect(() => {
    const handleResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      if (canvasRef.current) {
        canvasRef.current.width = window.innerWidth;
        canvasRef.current.height = window.innerHeight;
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Spawn Bots
  useEffect(() => {
    const bots: Player[] = [];
    const names = ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot", "Golf", "Hotel", "India", "Juliet", "Kilo", "Lima", "Mike", "November", "Oscar"];
    
    for (let i = 0; i < BOT_COUNT; i++) {
      // Spawn away from boss center and keep distance from player start
      const angle = Math.random() * Math.PI * 2;
      // Increased min distance to 800 to give player a safe start zone
      const dist = 800 + Math.random() * 900; 
      
      bots.push({
        id: `bot-${i}`,
        name: names[i % names.length],
        x: (WORLD_WIDTH/2) + Math.cos(angle) * dist,
        y: (WORLD_HEIGHT/2) + Math.sin(angle) * dist,
        radius: BASE_PLAYER_SIZE,
        color: `hsl(${Math.random() * 360}, 70%, 60%)`,
        vx: 0, vy: 0,
        hp: 100, maxHp: 100,
        isBot: true,
        score: 0,
        kills: 0,
        dashCooldown: 0,
        speedTimer: 0, damageTimer: 0, shieldTimer: 0
      });
    }
    botsRef.current = bots;
  }, []);

  // Load Boss Sprite
  useEffect(() => {
    if (bossData.spriteUrl) {
      const img = new Image();
      img.src = bossData.spriteUrl;
      img.onload = () => { bossImageRef.current = img; };
    }
  }, [bossData]);

  // --- Helper Functions ---

  const triggerShake = () => {
    // CSS Shake is applied to the canvas container
    if (containerRef.current) {
      containerRef.current.classList.remove('shake');
      void containerRef.current.offsetWidth;
      containerRef.current.classList.add('shake');
    }
  };

  const spawnParticles = (x: number, y: number, color: string, count: number, speed: number, sizeMult: number = 1) => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const v = Math.random() * speed;
      particlesRef.current.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        life: 1.0,
        maxLife: 1.0,
        color,
        size: (Math.random() * 3 + 2) * sizeMult
      });
    }
  };

  const spawnFloatingText = (text: string, x: number, y: number, color: string, size: number = 20) => {
    floatingTextsRef.current.push({
      x, y, text, color,
      life: 1.0, maxLife: 1.0, velocity: 1.5 + (size/20)
    });
  };

  const spawnPowerUp = () => {
    if (powerUpsRef.current.length >= MAX_POWERUPS) return;
    
    // Weighted random type
    const r = Math.random();
    let type = PowerUpType.HEAL;
    let color = '#22c55e'; // Green
    
    if (r < 0.4) { type = PowerUpType.HEAL; color = '#22c55e'; }
    else if (r < 0.65) { type = PowerUpType.SPEED; color = '#3b82f6'; } // Blue
    else if (r < 0.85) { type = PowerUpType.DAMAGE; color = '#ef4444'; } // Red
    else { type = PowerUpType.SHIELD; color = '#eab308'; } // Yellow

    const pad = 100;
    powerUpsRef.current.push({
      x: pad + Math.random() * (WORLD_WIDTH - pad*2),
      y: pad + Math.random() * (WORLD_HEIGHT - pad*2),
      radius: POWERUP_RADIUS,
      type,
      color,
      life: POWERUP_DESPAWN_TIME,
      maxLife: POWERUP_DESPAWN_TIME
    });
  };

  const handlePowerUpPickup = (player: Player, powerUp: PowerUp, index: number) => {
    powerUpsRef.current.splice(index, 1);
    
    spawnParticles(player.x, player.y, powerUp.color, 15, 4);

    switch(powerUp.type) {
      case PowerUpType.HEAL:
        player.hp = Math.min(player.maxHp, player.hp + 50);
        spawnFloatingText("HEAL +50", player.x, player.y - 40, powerUp.color);
        break;
      case PowerUpType.SPEED:
        player.speedTimer = POWERUP_EFFECT_DURATION;
        spawnFloatingText("SPEED UP!", player.x, player.y - 40, powerUp.color);
        break;
      case PowerUpType.DAMAGE:
        player.damageTimer = POWERUP_EFFECT_DURATION;
        spawnFloatingText("DAMAGE BOOST!", player.x, player.y - 40, powerUp.color);
        break;
      case PowerUpType.SHIELD:
        player.shieldTimer = POWERUP_EFFECT_DURATION;
        spawnFloatingText("SHIELDED!", player.x, player.y - 40, powerUp.color);
        break;
    }
  };

  const handleKill = (killerId: string, victim: Entity) => {
      // Check if player killed
      if (killerId === playerRef.current.id) {
          const p = playerRef.current;
          p.kills++;
          p.score += 500;
          // Growth
          p.radius = Math.min(MAX_PLAYER_SIZE, p.radius + 5);
          p.maxHp += 25;
          p.hp = Math.min(p.maxHp, p.hp + 50); // Heal
          
          spawnFloatingText("KILL!", p.x, p.y - 40, '#fbbf24', 30);
          spawnFloatingText("+HP", p.x, p.y - 60, '#34d399', 25);
      } else {
          // Check if bot killed
          const bot = botsRef.current.find(b => b.id === killerId);
          if (bot) {
              bot.kills++;
              bot.score += 500;
              bot.radius = Math.min(MAX_PLAYER_SIZE, bot.radius + 5);
              bot.maxHp += 25;
              bot.hp = Math.min(bot.maxHp, bot.hp + 50);
          }
      }
      
      // Explosion effect at victim
      spawnParticles(victim.x, victim.y, victim.color, 20, 5, 2);
  };

  const drawKey = (ctx: CanvasRenderingContext2D, key: string, x: number, y: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 2;
    // Keycap shape
    ctx.beginPath();
    ctx.roundRect(-15, -15, 30, 30, 5);
    ctx.fill();
    ctx.stroke();
    // Text
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(key, 0, 1);
    ctx.restore();
  };

  // --- Game Loop ---

  const update = useCallback((deltaTime: number) => {
    if (gameState !== GameState.PLAYING) return;

    const player = playerRef.current;
    const boss = bossRef.current;
    
    // Spawning Powerups randomly
    if (Math.random() < 0.005) { // Roughly every 3-4 seconds at 60fps
        spawnPowerUp();
    }

    // 1. Camera Follow (Lerp)
    const targetCamX = player.x - viewport.w / 2;
    const targetCamY = player.y - viewport.h / 2;
    // Smoothness factor
    const lerp = 0.1;
    cameraRef.current.x += (targetCamX - cameraRef.current.x) * lerp;
    cameraRef.current.y += (targetCamY - cameraRef.current.y) * lerp;
    
    // 2. Player Control
    const isPressed = (codes: string[]) => codes.some(c => keysRef.current[c]);
    
    // Decrement Timers
    if (player.dashCooldown > 0) player.dashCooldown -= deltaTime;
    if (player.speedTimer > 0) player.speedTimer -= deltaTime;
    if (player.damageTimer > 0) player.damageTimer -= deltaTime;
    if (player.shieldTimer > 0) player.shieldTimer -= deltaTime;

    // Mouse in World Space
    const mouseWorldX = mouseRef.current.x + cameraRef.current.x;
    const mouseWorldY = mouseRef.current.y + cameraRef.current.y;

    if (player.hp > 0) {
        // Tutorial Check: Move
        if (!tutorialRef.current.move && isPressed(['KeyW', 'w', 'ArrowUp', 'KeyS', 's', 'ArrowDown', 'KeyA', 'a', 'ArrowLeft', 'KeyD', 'd', 'ArrowRight'])) {
             tutorialRef.current.move = true;
        }

        // Dash Logic
        if (isPressed(['Space', ' ']) && player.dashCooldown <= 0 && !dashRef.current.active) {
            tutorialRef.current.dash = true; // Tutorial Check: Dash
            
            let dx = 0, dy = 0;
            if (isPressed(['KeyW', 'w', 'ArrowUp'])) dy -= 1;
            if (isPressed(['KeyS', 's', 'ArrowDown'])) dy += 1;
            if (isPressed(['KeyA', 'a', 'ArrowLeft'])) dx -= 1;
            if (isPressed(['KeyD', 'd', 'ArrowRight'])) dx += 1;
            
            if (dx === 0 && dy === 0) {
                const angle = Math.atan2(mouseWorldY - player.y, mouseWorldX - player.x);
                dx = Math.cos(angle); dy = Math.sin(angle);
            } else {
                const len = Math.sqrt(dx*dx + dy*dy);
                dx/=len; dy/=len;
            }
            dashRef.current = { active: true, timer: DASH_DURATION, vx: dx * DASH_SPEED, vy: dy * DASH_SPEED };
            player.dashCooldown = DASH_COOLDOWN;
        }

        if (dashRef.current.active) {
            player.x += dashRef.current.vx;
            player.y += dashRef.current.vy;
            dashRef.current.timer -= deltaTime;
            if (Math.random() > 0.5) spawnParticles(player.x, player.y, '#60a5fa', 1, 0, player.radius/10);
            if (dashRef.current.timer <= 0) dashRef.current.active = false;
        } else {
            let dx = 0, dy = 0;
            if (isPressed(['KeyW', 'w', 'ArrowUp', 'arrowup'])) dy -= 1;
            if (isPressed(['KeyS', 's', 'ArrowDown', 'arrowdown'])) dy += 1;
            if (isPressed(['KeyA', 'a', 'ArrowLeft', 'arrowleft'])) dx -= 1;
            if (isPressed(['KeyD', 'd', 'ArrowRight', 'arrowright'])) dx += 1;
            if (dx !== 0 || dy !== 0) {
                const len = Math.sqrt(dx*dx + dy*dy);
                dx/=len; dy/=len;
                // Speed increases if Speed Powerup is active
                const speedMultiplier = player.speedTimer > 0 ? 1.5 : 1.0;
                const speedMod = Math.max(0.6, 1 - ((player.radius - BASE_PLAYER_SIZE) / 100));
                
                player.x += dx * PLAYER_BASE_SPEED * speedMod * speedMultiplier; 
                player.y += dy * PLAYER_BASE_SPEED * speedMod * speedMultiplier;
                
                // Trail if fast
                if (player.speedTimer > 0 && Math.random() < 0.3) {
                     spawnParticles(player.x, player.y, '#3b82f6', 1, 0, 0.5);
                }
            }
        }
        // World Bounds
        player.x = Math.max(player.radius, Math.min(WORLD_WIDTH - player.radius, player.x));
        player.y = Math.max(player.radius, Math.min(WORLD_HEIGHT - player.radius, player.y));

        // Shooting
        if (mouseRef.current.down && Math.random() < 0.2) {
            tutorialRef.current.shoot = true; // Tutorial Check: Shoot
            
            const angle = Math.atan2(mouseWorldY - player.y, mouseWorldX - player.x);
            // Bullet size scales with player
            const sizeMod = player.radius / BASE_PLAYER_SIZE;
            const dmgMultiplier = player.damageTimer > 0 ? 2.0 : 1.0;
            const color = player.damageTimer > 0 ? '#ef4444' : '#facc15';
            
            projectilesRef.current.push({
                x: player.x + Math.cos(angle) * player.radius, 
                y: player.y + Math.sin(angle) * player.radius,
                vx: Math.cos(angle) * PROJECTILE_SPEED, vy: Math.sin(angle) * PROJECTILE_SPEED,
                radius: (5 * Math.sqrt(sizeMod)) * (player.damageTimer > 0 ? 1.5 : 1), 
                color: color, 
                damage: 8 * sizeMod * dmgMultiplier, 
                ownerId: player.id, 
                life: 100
            });
        }
    }

    // 3. Bots Logic (PvP enabled)
    botsRef.current.forEach((bot, i) => {
        if (bot.hp <= 0) return;
        
        // Decrement timers
        if (bot.speedTimer > 0) bot.speedTimer -= deltaTime;
        if (bot.damageTimer > 0) bot.damageTimer -= deltaTime;
        if (bot.shieldTimer > 0) bot.shieldTimer -= deltaTime;
        
        // Find closest target (Player, Boss, Other Bot, OR POWERUP)
        let target: Entity | PowerUp | null = null;
        let minDist = 9999;
        
        // Prioritize powerups if close
        const nearbyPowerUp = powerUpsRef.current.find(p => Math.hypot(p.x - bot.x, p.y - bot.y) < 300);
        if (nearbyPowerUp) {
            target = nearbyPowerUp;
            minDist = Math.hypot(nearbyPowerUp.x - bot.x, nearbyPowerUp.y - bot.y);
        } else {
            const possibleTargets = [...botsRef.current, player, boss].filter(e => e !== bot && e.hp > 0);
            possibleTargets.forEach(t => {
                const d = Math.hypot(t.x - bot.x, t.y - bot.y);
                if (d < minDist) { minDist = d; target = t; }
            });
        }

        if (target) {
            const dist = minDist;
            const angle = Math.atan2(target.y - bot.y, target.x - bot.x);
            
            // Movement AI
            let moveAngle = angle;
            // Behavior check: is it a powerup?
            const isPowerUp = (t: any): t is PowerUp => (t as PowerUp).type !== undefined;

            if (isPowerUp(target)) {
                 // Charge directly at powerup
                 moveAngle += 0;
            } else {
                // Combat spacing
                const tEntity = target as Entity;
                if (dist < 150 + tEntity.radius) moveAngle += Math.PI; // Retreat
                else if (dist > 400) moveAngle += 0; // Chase
                else moveAngle += Math.PI / 2; // Circle/Strafe
            }
            
            moveAngle += (Math.random() - 0.5) * 0.5; // Jitter

            const speedMultiplier = bot.speedTimer > 0 ? 1.5 : 1.0;
            const speedMod = Math.max(0.6, 1 - ((bot.radius - BASE_PLAYER_SIZE) / 100));
            bot.x += Math.cos(moveAngle) * BOT_BASE_SPEED * speedMod * speedMultiplier;
            bot.y += Math.sin(moveAngle) * BOT_BASE_SPEED * speedMod * speedMultiplier;

            // Shoot if target is enemy
            if (!isPowerUp(target) && Math.random() < 0.03) {
                 const dmgMultiplier = bot.damageTimer > 0 ? 2.0 : 1.0;
                 projectilesRef.current.push({
                    x: bot.x, y: bot.y,
                    vx: Math.cos(angle) * PROJECTILE_SPEED,
                    vy: Math.sin(angle) * PROJECTILE_SPEED,
                    radius: 5 * (bot.radius/BASE_PLAYER_SIZE) * (bot.damageTimer > 0 ? 1.5 : 1), 
                    color: bot.damageTimer > 0 ? '#ef4444' : bot.color, 
                    damage: 5 * (bot.radius/BASE_PLAYER_SIZE) * dmgMultiplier, 
                    ownerId: bot.id, 
                    life: 80
                });
            }
        } else {
             // Idle wander
             bot.x += (Math.random()-0.5) * 2;
             bot.y += (Math.random()-0.5) * 2;
        }
        
        // Bounds
        bot.x = Math.max(bot.radius, Math.min(WORLD_WIDTH - bot.radius, bot.x));
        bot.y = Math.max(bot.radius, Math.min(WORLD_HEIGHT - bot.radius, bot.y));
    });

    // 4. Power Up Collision Check & Lifecycle
    const livingPlayers = [player, ...botsRef.current].filter(p => p.hp > 0);
    for (let i = powerUpsRef.current.length - 1; i >= 0; i--) {
        const p = powerUpsRef.current[i];
        
        // Decrement Life
        p.life -= deltaTime;
        if (p.life <= 0) {
            powerUpsRef.current.splice(i, 1);
            continue;
        }

        let pickedUp = false;
        
        for (const entity of livingPlayers) {
            const dist = Math.hypot(p.x - entity.x, p.y - entity.y);
            if (dist < p.radius + entity.radius) {
                handlePowerUpPickup(entity, p, i);
                pickedUp = true;
                break;
            }
        }
        // Don't need to manually remove if pickedUp is true because handlePowerUpPickup splices
    }

    // 5. Boss AI
    if (boss.hp > 0) {
        // Target random living player/bot
        const targets = [player, ...botsRef.current].filter(e => e.hp > 0);
        if (targets.length > 0) {
            const target = targets[Math.floor(Math.random() * targets.length)]; // Change target often
            const angle = Math.atan2(target.y - boss.y, target.x - boss.x);
            // Cap speed for fairness
            boss.x += Math.cos(angle) * (bossData.speed * BOSS_SPEED_MULT);
            boss.y += Math.sin(angle) * (bossData.speed * BOSS_SPEED_MULT);
        }
        
        boss.attackTimer += deltaTime;
        const currentAttack = bossData.attacks[boss.currentAttackIndex];
        
        if (boss.attackTimer > currentAttack.cooldown) {
            boss.attackTimer = 0;
            // Execute Attack
            if (currentAttack.type === AttackType.SPREAD) {
                for (let i = 0; i < 16; i++) {
                    const a = (Math.PI * 2 / 16) * i;
                    projectilesRef.current.push({
                        x: boss.x, y: boss.y,
                        vx: Math.cos(a) * (PROJECTILE_SPEED * 0.7), vy: Math.sin(a) * (PROJECTILE_SPEED * 0.7),
                        radius: 10, color: currentAttack.color, damage: currentAttack.damage, ownerId: 'boss', life: 250
                    });
                }
            } else if (currentAttack.type === AttackType.DIRECT) {
                 targets.forEach(p => {
                     const a = Math.atan2(p.y - boss.y, p.x - boss.x);
                     projectilesRef.current.push({
                        x: boss.x, y: boss.y,
                        vx: Math.cos(a) * (PROJECTILE_SPEED * 0.8), vy: Math.sin(a) * (PROJECTILE_SPEED * 0.8),
                        radius: 12, color: currentAttack.color, damage: currentAttack.damage, ownerId: 'boss', life: 250
                    });
                 });
            } else if (currentAttack.type === AttackType.CHARGE) {
                 const t = targets[0] || {x: WORLD_WIDTH/2, y:WORLD_HEIGHT/2};
                 const a = Math.atan2(t.y - boss.y, t.x - boss.x);
                 boss.x += Math.cos(a) * 150; // Slower charge
                 boss.y += Math.sin(a) * 150;
                 spawnParticles(boss.x, boss.y, '#ffffff', 30, 8);
            } else if (currentAttack.type === AttackType.AOE) {
                 for (let i = 0; i < 48; i++) {
                    const a = (Math.PI * 2 / 48) * i;
                    projectilesRef.current.push({
                        x: boss.x, y: boss.y,
                        vx: Math.cos(a) * (PROJECTILE_SPEED * 0.5), vy: Math.sin(a) * (PROJECTILE_SPEED * 0.5),
                        radius: 15, color: currentAttack.color, damage: currentAttack.damage * 1.5, ownerId: 'boss', life: 180
                    });
                }
            }
            boss.currentAttackIndex = (boss.currentAttackIndex + 1) % bossData.attacks.length;
        }
        // Boss bounds
        boss.x = Math.max(boss.radius, Math.min(WORLD_WIDTH - boss.radius, boss.x));
        boss.y = Math.max(boss.radius, Math.min(WORLD_HEIGHT - boss.radius, boss.y));
    } else if (gameState === GameState.PLAYING) {
        setGameState(GameState.VICTORY);
    }

    // 6. Physics & Collision
    const allEntities = [player, ...botsRef.current, boss]; // Boss is last
    
    for (let i = projectilesRef.current.length - 1; i >= 0; i--) {
        const p = projectilesRef.current[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
        
        // Bounds check
        if (p.x < 0 || p.x > WORLD_WIDTH || p.y < 0 || p.y > WORLD_HEIGHT || p.life <= 0) {
            projectilesRef.current.splice(i, 1);
            continue;
        }

        let hit = false;
        // Check collision against ALL entities (PvP support)
        for (const entity of allEntities) {
            // Can't hit self or already dead
            if (entity.hp <= 0) continue;
            // Players/Bots have IDs, Boss doesn't (hacky check but works)
            const entityId = (entity as Player).id || 'boss';
            if (entityId === p.ownerId) continue; 
            
            // Circular Collision
            const dx = p.x - entity.x;
            const dy = p.y - entity.y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            
            if (dist < p.radius + entity.radius) {
                // Special Case: Player Invulnerable during Dash
                if (entity === player && dashRef.current.active) continue;

                // Hit!
                const isShielded = (entity as Player).shieldTimer > 0;
                
                if (isShielded) {
                     spawnParticles(entity.x, entity.y, '#facc15', 5, 5); // Sparks
                     spawnFloatingText("BLOCKED", entity.x, entity.y - entity.radius - 10, '#facc15', 16);
                } else {
                    entity.hp -= p.damage;
                    spawnParticles(entity.x, entity.y, entity.color, 3, 3);
                    
                    // Show Damage Number
                    spawnFloatingText(`${Math.floor(p.damage)}`, entity.x, entity.y - entity.radius, '#ef4444', 15 + p.damage/2);
                    
                    if (entity === player) triggerShake();
                    
                    // Score Update
                    if (p.ownerId === player.id) player.score += p.damage;
                    else {
                        const b = botsRef.current.find(bot => bot.id === p.ownerId);
                        if (b) b.score += p.damage;
                    }

                    // Death Logic
                    if (entity.hp <= 0) {
                        entity.hp = 0;
                        if (entity === player) onPlayerDeath();
                        handleKill(p.ownerId, entity);
                    }
                }

                hit = true;
                break; // One bullet hits one target
            }
        }
        if (hit) projectilesRef.current.splice(i, 1);
    }

    // Particles & Text Update
    for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const p = particlesRef.current[i];
        p.x += p.vx; p.y += p.vy; p.life -= 0.05;
        if (p.life <= 0) particlesRef.current.splice(i, 1);
    }
    for (let i = floatingTextsRef.current.length - 1; i >= 0; i--) {
        const ft = floatingTextsRef.current[i];
        ft.y -= ft.velocity; ft.life -= 0.02;
        if (ft.life <= 0) floatingTextsRef.current.splice(i, 1);
    }

    // Prepare Leaderboard Report
    const report: {[key:string]: number} = {};
    report[player.name] = player.score;
    botsRef.current.forEach(b => report[b.name] = b.score);
    setDamageReport(report);

  }, [gameState, bossData, viewport, setGameState, onPlayerDeath]);

  // --- Rendering ---
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 1. Clear Screen
    ctx.fillStyle = '#020617'; // Darker slate
    ctx.fillRect(0, 0, viewport.w, viewport.h);

    const cx = cameraRef.current.x;
    const cy = cameraRef.current.y;

    ctx.save();
    ctx.translate(-cx, -cy);

    // 2. Dynamic Grid (Infinite Feel)
    // We only draw lines visible in viewport + margin
    const gridSize = 100;
    const startX = Math.floor(cx / gridSize) * gridSize;
    const startY = Math.floor(cy / gridSize) * gridSize;
    
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = startX; x < cx + viewport.w + gridSize; x += gridSize) {
        if (x >= 0 && x <= WORLD_WIDTH) { // Clip to world
            ctx.moveTo(x, Math.max(0, cy));
            ctx.lineTo(x, Math.min(WORLD_HEIGHT, cy + viewport.h));
        }
    }
    for (let y = startY; y < cy + viewport.h + gridSize; y += gridSize) {
        if (y >= 0 && y <= WORLD_HEIGHT) {
            ctx.moveTo(Math.max(0, cx), y);
            ctx.lineTo(Math.min(WORLD_WIDTH, cx + viewport.w), y);
        }
    }
    ctx.stroke();

    // World Borders
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 5;
    ctx.strokeRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // 3. Power Ups (Under entities)
    powerUpsRef.current.forEach(p => {
        // Blink if about to expire
        if (p.life < 3000) {
            if (Math.floor(p.life / 200) % 2 === 0) return; // Blink off
        }

        // Glow
        const pulse = 1 + Math.sin(Date.now() / 200) * 0.2;
        ctx.shadowBlur = 15;
        ctx.shadowColor = p.color;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        
        // Icon
        ctx.fillStyle = 'white';
        ctx.font = 'bold 16px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        let char = '';
        if(p.type === PowerUpType.HEAL) char = '+';
        else if(p.type === PowerUpType.SPEED) char = '>>';
        else if(p.type === PowerUpType.DAMAGE) char = 'x2';
        else if(p.type === PowerUpType.SHIELD) char = 'O';
        ctx.fillText(char, p.x, p.y);
    });

    // 4. Draw Entities
    const entities = [bossRef.current, ...botsRef.current, playerRef.current];
    // Sort by Y for simple depth
    entities.sort((a,b) => a.y - b.y);

    entities.forEach(e => {
        if (e.hp <= 0) return;
        
        ctx.save();
        ctx.translate(e.x, e.y);
        
        // Name & HP Bar (Skip for Boss, has own UI)
        if (e !== bossRef.current) {
            const p = e as Player;
            // Name
            ctx.fillStyle = '#ffffff';
            ctx.font = `bold 12px Arial`;
            ctx.textAlign = 'center';
            ctx.shadowColor = 'black';
            ctx.shadowBlur = 4;
            ctx.fillText(p.name, 0, -e.radius - 15);
            
            // HP Bar
            const hpPct = p.hp / p.maxHp;
            const barW = e.radius * 2;
            ctx.fillStyle = '#374151';
            ctx.fillRect(-e.radius, -e.radius - 10, barW, 6);
            ctx.fillStyle = p.id === playerRef.current.id ? '#10b981' : '#f43f5e';
            ctx.fillRect(-e.radius, -e.radius - 10, barW * hpPct, 6);
        }

        // Active Powerup Visuals (Under body)
        const p = e as Player;
        if (p.shieldTimer && p.shieldTimer > 0) {
             ctx.beginPath();
             ctx.arc(0,0, e.radius + 5, 0, Math.PI * 2);
             ctx.lineWidth = 3;
             ctx.strokeStyle = '#eab308'; // Gold
             ctx.shadowBlur = 10;
             ctx.shadowColor = '#eab308';
             ctx.stroke();
             ctx.shadowBlur = 0;
        }
        if (p.damageTimer && p.damageTimer > 0) {
             ctx.beginPath();
             ctx.arc(0,0, e.radius + 8, 0, Math.PI * 2);
             ctx.lineWidth = 2;
             ctx.strokeStyle = '#ef4444'; // Red
             ctx.setLineDash([5, 5]);
             ctx.stroke();
             ctx.setLineDash([]);
        }

        // Draw Body
        if (e === bossRef.current) {
            // Boss Draw
            ctx.shadowColor = e.color;
            ctx.shadowBlur = 20;
            if (bossImageRef.current) {
                ctx.drawImage(bossImageRef.current, -e.radius, -e.radius, e.radius*2, e.radius*2);
            } else {
                ctx.fillStyle = e.color;
                ctx.beginPath(); ctx.arc(0,0,e.radius,0,Math.PI*2); ctx.fill();
            }
        } else {
            // Player/Bot Draw
            ctx.shadowColor = e.color;
            ctx.shadowBlur = 10;
            ctx.fillStyle = e.color;
            ctx.beginPath();
            ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
            ctx.fill();
        }
        
        ctx.restore();
    });

    // 5. Projectiles
    projectilesRef.current.forEach(p => {
        ctx.fillStyle = p.color;
        ctx.shadowBlur = 5;
        ctx.shadowColor = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
    });

    // 6. Particles
    particlesRef.current.forEach(p => {
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1.0;
    });

    // 7. Floating Text
    floatingTextsRef.current.forEach(ft => {
        ctx.globalAlpha = ft.life;
        ctx.fillStyle = ft.color;
        ctx.font = "bold 24px 'Courier New'";
        ctx.strokeStyle = 'black';
        ctx.lineWidth = 3;
        ctx.textAlign = 'center';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.globalAlpha = 1.0;
    });

    // 8. Tutorial Overlay
    const player = playerRef.current;
    if (!tutorialRef.current.move) {
        // Draw Keys above player
        drawKey(ctx, 'W', player.x, player.y - 60);
        drawKey(ctx, 'A', player.x - 32, player.y - 28);
        drawKey(ctx, 'S', player.x, player.y - 28);
        drawKey(ctx, 'D', player.x + 32, player.y - 28);
        
        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('MOVE', player.x, player.y - 80);
    } else if (!tutorialRef.current.shoot) {
        const mx = mouseRef.current.x + cx;
        const my = mouseRef.current.y + cy;
        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('CLICK TO SHOOT', mx, my - 30);
    } else if (!tutorialRef.current.dash) {
        // Draw Spacebar below
        ctx.save();
        ctx.translate(player.x, player.y + 60);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(-40, -10, 80, 20, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 10px Arial'; ctx.textAlign = 'center'; ctx.fillText('SPACE', 0, 4);
        ctx.restore();
        
        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('DASH', player.x, player.y + 85);
    }


    // 9. Cursor (World Space)
    if (gameState === GameState.PLAYING) {
        const mx = mouseRef.current.x + cx;
        const my = mouseRef.current.y + cy;
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(mx, my, 10, 0, Math.PI*2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(mx-15, my); ctx.lineTo(mx+15, my); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(mx, my-15); ctx.lineTo(mx, my+15); ctx.stroke();
    }

    ctx.restore();

  }, [bossData, gameState, viewport]);

  // --- Loop Boilerplate ---
  const loop = useCallback(() => {
    update(16.6);
    draw();
    requestRef.current = requestAnimationFrame(loop);
  }, [update, draw]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(loop);
    return () => { if (requestRef.current) cancelAnimationFrame(requestRef.current); };
  }, [loop]);

  // Input Listeners
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => { keysRef.current[e.code] = true; keysRef.current[e.key.toLowerCase()] = true; };
    const handleKeyUp = (e: KeyboardEvent) => { keysRef.current[e.code] = false; keysRef.current[e.key.toLowerCase()] = false; };
    const handleMouseMove = (e: MouseEvent) => {
        mouseRef.current.x = e.clientX;
        mouseRef.current.y = e.clientY;
    };
    const handleMouseDown = () => { mouseRef.current.down = true; };
    const handleMouseUp = () => { mouseRef.current.down = false; };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mousedown', handleMouseDown);
        window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  // --- HUD Render ---
  return (
    <div ref={containerRef} className="fixed inset-0 w-full h-full overflow-hidden cursor-none">
      <canvas ref={canvasRef} className="block w-full h-full bg-slate-950" />
      
      {/* 1. Leaderboard Overlay (Top Right) */}
      <div className="absolute top-4 right-4 w-64 bg-black/50 backdrop-blur-sm border border-slate-700 rounded-lg p-3 text-white pointer-events-none select-none">
          <h3 className="text-xs font-bold text-yellow-400 uppercase tracking-widest mb-2 border-b border-white/10 pb-1">Leaderboard</h3>
          <div className="flex flex-col gap-1">
             {(Object.entries(damageReport) as [string, number][])
                .sort(([, a], [, b]) => b - a)
                .slice(0, 5) // Top 5
                .map(([name, score], i) => (
                   <div key={name} className="flex justify-between text-sm">
                      <span className={i===0 ? 'text-yellow-300 font-bold' : 'text-slate-300'}>{i+1}. {name}</span>
                      <span className="font-mono opacity-70">{Math.floor(score)}</span>
                   </div>
                ))
             }
             {/* Always show Player rank if not in top 5? Skipped for MVP */}
          </div>
      </div>

      {/* 2. Boss Health (Top Center) */}
      <div className="absolute top-4 left-1/2 transform -translate-x-1/2 w-1/2 max-w-3xl pointer-events-none">
           <div className="flex justify-between text-white text-sm font-bold mb-1 shadow-black drop-shadow-md px-1">
              <span className="text-red-400 uppercase tracking-widest">{bossData.name}</span>
              <span>{Math.floor(bossRef.current.hp)} HP</span>
           </div>
           <div className="h-4 bg-slate-900/80 border border-slate-600 rounded-full overflow-hidden backdrop-blur">
              <div 
                className="h-full bg-gradient-to-r from-red-600 to-red-500 transition-all duration-200"
                style={{ width: `${(Math.max(0, bossRef.current.hp) / bossData.maxHp) * 100}%` }}
              />
           </div>
      </div>

      {/* 3. Player Stats (Bottom Left) */}
      {gameState === GameState.PLAYING && (
          <div className="absolute bottom-6 left-6 pointer-events-none flex flex-col gap-2">
               <div className="text-white text-xl font-bold font-mono tracking-tighter">
                   SCORE: <span className="text-yellow-400">{Math.floor(playerRef.current.score)}</span>
               </div>
               <div className="text-white text-sm font-mono opacity-80">
                   KILLS: <span className="text-red-400">{playerRef.current.kills}</span>
               </div>
               <div className="flex items-center gap-2 mt-2">
                   {/* Dash Icon */}
                   <div className={`w-10 h-10 rounded border flex items-center justify-center transition-all ${playerRef.current.dashCooldown <= 0 ? 'bg-blue-600 border-blue-400 shadow-lg shadow-blue-500/50' : 'bg-slate-800 border-slate-600 opacity-50'}`}>
                       <span className="text-[10px] font-bold text-white">DASH</span>
                   </div>
               </div>
          </div>
      )}
      
      {/* 4. Mini-map (Optional, simplified as just text for now or simple circle) */}
      <div className="absolute bottom-6 right-6 w-32 h-32 bg-black/60 border border-slate-600 rounded-full overflow-hidden opacity-80 pointer-events-none">
           {/* Simple relative dot drawing for minimap */}
           <div className="relative w-full h-full">
               {[bossRef.current, playerRef.current, ...botsRef.current].map((e, i) => {
                   if (e.hp <= 0) return null;
                   const mx = (e.x / WORLD_WIDTH) * 100;
                   const my = (e.y / WORLD_HEIGHT) * 100;
                   const col = e === playerRef.current ? '#3b82f6' : (e === bossRef.current ? '#ef4444' : '#94a3b8');
                   const size = e === bossRef.current ? 8 : 4;
                   return (
                       <div key={i} 
                            className="absolute rounded-full transform -translate-x-1/2 -translate-y-1/2"
                            style={{ left: `${mx}%`, top: `${my}%`, width: size, height: size, backgroundColor: col }} 
                       />
                   )
               })}
           </div>
      </div>

      {/* 5. End Game Overlay */}
      {(gameState === GameState.VICTORY || gameState === GameState.GAME_OVER) && (
          <div className="absolute inset-0 bg-black/80 flex items-center justify-center z-50 backdrop-blur-md cursor-auto pointer-events-auto">
              <div className="text-center p-10 bg-slate-900 border border-slate-600 rounded-2xl shadow-2xl max-w-lg transform scale-110">
                  <h2 className={`text-6xl font-black mb-2 ${gameState === GameState.VICTORY ? 'text-transparent bg-clip-text bg-gradient-to-br from-green-400 to-emerald-600' : 'text-red-600'}`}>
                      {gameState === GameState.VICTORY ? 'VICTORY' : 'ELIMINATED'}
                  </h2>
                  <p className="text-2xl text-white mb-6 font-light">
                      {gameState === GameState.VICTORY ? "The titan has fallen!" : "Better luck next time."}
                  </p>
                  
                  <div className="grid grid-cols-2 gap-4 mb-8 text-left bg-slate-800 p-4 rounded-lg">
                      <div>
                          <p className="text-xs text-slate-400 uppercase">Final Score</p>
                          <p className="text-2xl font-mono text-yellow-400">{Math.floor(playerRef.current.score)}</p>
                      </div>
                      <div>
                          <p className="text-xs text-slate-400 uppercase">Kills</p>
                          <p className="text-2xl font-mono text-red-400">{playerRef.current.kills}</p>
                      </div>
                  </div>

                  <button 
                    onClick={() => setGameState(GameState.MENU)}
                    className="px-8 py-3 w-full bg-white text-slate-900 font-bold text-lg rounded hover:bg-slate-200 transition-colors shadow-[0_0_20px_rgba(255,255,255,0.3)]"
                  >
                      RETURN TO MENU
                  </button>
              </div>
          </div>
      )}
    </div>
  );
};
