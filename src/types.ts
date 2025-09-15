// Типы для MemeLab приложения

export interface CloudflareBindings {
  DB: D1Database;
}

export interface User {
  id: number;
  email: string;
  username: string;
  password_hash: string;
  display_name: string;
  avatar_url?: string;
  balance: number; // в копейках
  total_earned: number; // в копейках
  level: number;
  experience: number;
  ratings_count: number;
  comments_count: number;
  analyses_count: number;
  is_admin: boolean;
  is_banned: boolean;
  created_at: string;
  last_activity: string;
}

export interface Meme {
  id: number;
  title: string;
  description?: string;
  image_url: string;
  category: string;
  uploaded_by: number;
  is_active: boolean;
  total_ratings: number;
  average_rating: number;
  total_comments: number;
  total_analyses: number;
  created_at: string;
}

export interface MemeRating {
  id: number;
  user_id: number;
  meme_id: number;
  rating: number; // 1-10
  comment?: string;
  analysis?: string;
  reward_earned: number; // в копейках
  created_at: string;
}

export interface Transaction {
  id: number;
  user_id: number;
  type: 'earn' | 'withdraw';
  amount: number; // в копейках
  reason: string;
  reference_type?: 'rating' | 'comment' | 'analysis' | 'withdrawal';
  reference_id?: number;
  status: 'pending' | 'completed' | 'failed';
  created_at: string;
}

export interface Achievement {
  id: number;
  name: string;
  description: string;
  icon: string;
  condition_type: 'ratings_count' | 'earnings' | 'level' | 'comments_count' | 'analyses_count';
  condition_value: number;
  reward_amount: number; // в копейках
  created_at: string;
}

export interface UserAchievement {
  id: number;
  user_id: number;
  achievement_id: number;
  earned_at: string;
}

export interface Withdrawal {
  id: number;
  user_id: number;
  amount: number; // в копейках
  method: string;
  details: string; // JSON
  status: 'pending' | 'processing' | 'completed' | 'rejected';
  admin_notes?: string;
  processed_by?: number;
  processed_at?: string;
  created_at: string;
}

// API Response типы
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  username: string;
  password: string;
  display_name: string;
}

export interface RateMemeRequest {
  meme_id: number;
  rating: number; // 1-10
  comment?: string;
  analysis?: string;
}

export interface UploadMemeRequest {
  title: string;
  description?: string;
  image_url: string;
  category?: string;
}

// Вспомогательные типы
export interface UserStats {
  level: number;
  experience: number;
  next_level_exp: number;
  balance_rubles: number;
  total_earned_rubles: number;
  ratings_count: number;
  comments_count: number;
  analyses_count: number;
  achievements_count: number;
}

export interface MemeWithUserRating extends Meme {
  user_rating?: MemeRating;
  can_rate: boolean;
}

export interface LeaderboardEntry {
  user_id: number;
  username: string;
  display_name: string;
  total_earned: number;
  level: number;
  ratings_count: number;
  position: number;
}

// Константы для геймификации
export const REWARDS = {
  RATING: 100, // 1 рубль за оценку
  COMMENT: 200, // 2 рубля за комментарий (50+ символов)
  ANALYSIS: 500, // 5 рублей за анализ
} as const;

export const LEVEL_REQUIREMENTS = {
  1: 0,
  2: 500,
  3: 1200,
  4: 2000,
  5: 3000,
  6: 4500,
  7: 6500,
  8: 9000,
  9: 12000,
  10: 15500,
} as const;

export const WITHDRAWAL_MINIMUM = 5000; // 50 рублей минимум для вывода