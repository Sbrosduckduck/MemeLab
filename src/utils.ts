// Утилиты для MemeLab

import { LEVEL_REQUIREMENTS } from './types';

/**
 * Конвертирует копейки в рубли
 */
export function kopecksToRubles(kopecks: number): number {
  return Math.floor(kopecks / 100);
}

/**
 * Конвертирует рубли в копейки  
 */
export function rublesToKopecks(rubles: number): number {
  return rubles * 100;
}

/**
 * Форматирует сумму в рублях
 */
export function formatRubles(kopecks: number): string {
  const rubles = kopecks / 100;
  return rubles.toLocaleString('ru-RU', { 
    style: 'currency', 
    currency: 'RUB',
    minimumFractionDigits: rubles % 1 === 0 ? 0 : 2
  });
}

/**
 * Вычисляет уровень пользователя по опыту
 */
export function calculateLevel(experience: number): number {
  let level = 1;
  
  for (const [lvl, requiredExp] of Object.entries(LEVEL_REQUIREMENTS)) {
    if (experience >= requiredExp) {
      level = parseInt(lvl);
    }
  }
  
  return level;
}

/**
 * Вычисляет опыт для следующего уровня
 */
export function getNextLevelExperience(level: number): number {
  const nextLevel = level + 1;
  return LEVEL_REQUIREMENTS[nextLevel as keyof typeof LEVEL_REQUIREMENTS] || LEVEL_REQUIREMENTS[10];
}

/**
 * Простое хеширование пароля (в продакшене использовать bcrypt)
 */
export async function hashPassword(password: string): Promise<string> {
  // В реальном приложении использовать bcrypt или argon2
  const encoder = new TextEncoder();
  const data = encoder.encode(password + 'memelab_salt_2024');
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Проверка пароля
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const newHash = await hashPassword(password);
  return newHash === hash;
}

/**
 * Генерация JWT токена (упрощенная версия)
 */
export async function generateJWT(payload: any, secret: string = 'memelab_secret'): Promise<string> {
  const header = { alg: 'HS256', typ: 'JWT' };
  
  const encodedHeader = btoa(JSON.stringify(header));
  const encodedPayload = btoa(JSON.stringify(payload));
  
  const signature = await createSignature(`${encodedHeader}.${encodedPayload}`, secret);
  
  return `${encodedHeader}.${encodedPayload}.${signature}`;
}

/**
 * Проверка JWT токена
 */
export async function verifyJWT(token: string, secret: string = 'memelab_secret'): Promise<any> {
  try {
    const [header, payload, signature] = token.split('.');
    
    const expectedSignature = await createSignature(`${header}.${payload}`, secret);
    
    if (signature !== expectedSignature) {
      return null;
    }
    
    return JSON.parse(atob(payload));
  } catch (error) {
    return null;
  }
}

/**
 * Создание подписи для JWT
 */
async function createSignature(data: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  const hashArray = Array.from(new Uint8Array(signature));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Валидация email
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Валидация username
 */
export function isValidUsername(username: string): boolean {
  const usernameRegex = /^[a-zA-Z0-9_]{3,20}$/;
  return usernameRegex.test(username);
}

/**
 * Валидация рейтинга мема
 */
export function isValidRating(rating: number): boolean {
  return Number.isInteger(rating) && rating >= 1 && rating <= 10;
}

/**
 * Валидация комментария для получения награды
 */
export function isValidCommentForReward(comment: string): boolean {
  return comment && comment.trim().length >= 50;
}

/**
 * Валидация анализа для получения награды
 */
export function isValidAnalysisForReward(analysis: string): boolean {
  return analysis && analysis.trim().length >= 100;
}

/**
 * Форматирование даты для отображения
 */
export function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString('ru-RU', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

/**
 * Относительное время (например "2 часа назад")
 */
export function timeAgo(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  
  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);
  
  if (diffDays > 0) return `${diffDays} дн. назад`;
  if (diffHours > 0) return `${diffHours} ч. назад`;
  if (diffMinutes > 0) return `${diffMinutes} мин. назад`;
  return 'только что';
}

/**
 * Генерация случайного ID
 */
export function generateId(): string {
  return Math.random().toString(36).substr(2, 9);
}

/**
 * Обрезка текста с многоточием
 */
export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength - 3) + '...';
}