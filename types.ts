
export enum AttackType {
  SPREAD = 'SPREAD',
  DIRECT = 'DIRECT',
  CHARGE = 'CHARGE',
  AOE = 'AOE',
  BEAM = 'BEAM'
}

export enum PowerUpType {
  HEAL = 'HEAL',
  SPEED = 'SPEED',
  DAMAGE = 'DAMAGE',
  SHIELD = 'SHIELD'
}

export interface BossAttack {
  name: string;
  type: AttackType;
  damage: number;
  cooldown: number; // in frames or ms
  color: string;
  warningMessage: string;
}

export interface BossData {
  name: string;
  title: string;
  description: string;
  visualDescription: string;
  maxHp: number;
  speed: number;
  attacks: BossAttack[];
  weakness: string;
  spriteUrl?: string; // Base64 data URI
}

export interface Entity {
  x: number;
  y: number;
  radius: number;
  color: string;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
}

export interface Player extends Entity {
  id: string;
  name: string;
  isBot: boolean;
  score: number;
  kills: number;
  dashCooldown: number;
  // Power-up timers (in ms)
  speedTimer: number;
  damageTimer: number;
  shieldTimer: number;
}

export interface PowerUp {
  x: number;
  y: number;
  radius: number;
  type: PowerUpType;
  color: string;
  life: number;     // Remaining time in ms
  maxLife: number;  // Total time in ms
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  damage: number;
  ownerId: string; // 'boss' or player ID
  life: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  velocity: number;
}

export enum GameState {
  MENU = 'MENU',
  GENERATING = 'GENERATING',
  PLAYING = 'PLAYING',
  GAME_OVER = 'GAME_OVER',
  VICTORY = 'VICTORY'
}
