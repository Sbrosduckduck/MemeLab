import { Hono } from 'hono'
import { CloudflareBindings, User, Transaction, UserStats, LeaderboardEntry, ApiResponse, WITHDRAWAL_MINIMUM } from '../types'
import { requireAuth } from './auth'
import { kopecksToRubles, formatRubles, calculateLevel, getNextLevelExperience } from '../utils'

export const userRoutes = new Hono<{ Bindings: CloudflareBindings }>()

// Получить профиль пользователя
userRoutes.get('/profile', requireAuth, async (c) => {
  try {
    const user = c.get('user') as User

    // Получаем детальную статистику
    const stats = await c.env.DB.prepare(`
      SELECT 
        COUNT(DISTINCT mr.id) as total_ratings,
        COUNT(DISTINCT CASE WHEN mr.comment IS NOT NULL AND LENGTH(mr.comment) >= 50 THEN mr.id END) as total_comments,
        COUNT(DISTINCT CASE WHEN mr.analysis IS NOT NULL AND LENGTH(mr.analysis) >= 100 THEN mr.id END) as total_analyses,
        COALESCE(SUM(mr.reward_earned), 0) as total_earned_from_ratings
      FROM meme_ratings mr
      WHERE mr.user_id = ?
    `).bind(user.id).first<{
      total_ratings: number,
      total_comments: number,
      total_analyses: number,
      total_earned_from_ratings: number
    }>()

    // Получаем количество достижений
    const achievementsCount = await c.env.DB.prepare(`
      SELECT COUNT(*) as count FROM user_achievements WHERE user_id = ?
    `).bind(user.id).first<{ count: number }>()

    // Вычисляем статистику
    const nextLevelExp = getNextLevelExperience(user.level)
    
    const userStats: UserStats = {
      level: user.level,
      experience: user.experience,
      next_level_exp: nextLevelExp,
      balance_rubles: kopecksToRubles(user.balance),
      total_earned_rubles: kopecksToRubles(user.total_earned),
      ratings_count: stats?.total_ratings || 0,
      comments_count: stats?.total_comments || 0,
      analyses_count: stats?.total_analyses || 0,
      achievements_count: achievementsCount?.count || 0
    }

    // Удаляем пароль из ответа
    const { password_hash, ...userWithoutPassword } = user

    return c.json<ApiResponse<{ user: any, stats: UserStats }>>({
      success: true,
      data: {
        user: userWithoutPassword,
        stats: userStats
      }
    })

  } catch (error) {
    console.error('Get profile error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при получении профиля'
    }, 500)
  }
})

// Получить транзакции пользователя
userRoutes.get('/transactions', requireAuth, async (c) => {
  try {
    const userId = c.get('userId') as number
    const page = parseInt(c.req.query('page') || '1')
    const limit = parseInt(c.req.query('limit') || '20')
    const offset = (page - 1) * limit

    const transactions = await c.env.DB.prepare(`
      SELECT * FROM transactions 
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `).bind(userId, limit, offset).all<Transaction>()

    const { total } = await c.env.DB.prepare(`
      SELECT COUNT(*) as total FROM transactions WHERE user_id = ?
    `).bind(userId).first<{ total: number }>() || { total: 0 }

    return c.json<ApiResponse<{ transactions: Transaction[], pagination: any }>>({
      success: true,
      data: {
        transactions: transactions.results || [],
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    })

  } catch (error) {
    console.error('Get transactions error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при получении транзакций'
    }, 500)
  }
})

// Получить достижения пользователя
userRoutes.get('/achievements', requireAuth, async (c) => {
  try {
    const userId = c.get('userId') as number

    // Получаем полученные достижения
    const earnedAchievements = await c.env.DB.prepare(`
      SELECT a.*, ua.earned_at
      FROM achievements a
      JOIN user_achievements ua ON a.id = ua.achievement_id
      WHERE ua.user_id = ?
      ORDER BY ua.earned_at DESC
    `).bind(userId).all()

    // Получаем все доступные достижения
    const allAchievements = await c.env.DB.prepare(`
      SELECT a.*, 
        CASE WHEN ua.id IS NOT NULL THEN TRUE ELSE FALSE END as earned,
        ua.earned_at
      FROM achievements a
      LEFT JOIN user_achievements ua ON a.id = ua.achievement_id AND ua.user_id = ?
      ORDER BY a.id
    `).bind(userId).all()

    return c.json<ApiResponse<{ earned: any[], all: any[] }>>({
      success: true,
      data: {
        earned: earnedAchievements.results || [],
        all: allAchievements.results || []
      }
    })

  } catch (error) {
    console.error('Get achievements error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при получении достижений'
    }, 500)
  }
})

// Лидерборд пользователей
userRoutes.get('/leaderboard', async (c) => {
  try {
    const type = c.req.query('type') || 'earnings' // earnings, ratings, level
    const limit = parseInt(c.req.query('limit') || '50')

    let orderBy = 'total_earned DESC'
    
    switch (type) {
      case 'ratings':
        orderBy = 'ratings_count DESC, total_earned DESC'
        break
      case 'level':
        orderBy = 'level DESC, experience DESC, total_earned DESC'
        break
      case 'earnings':
      default:
        orderBy = 'total_earned DESC'
        break
    }

    const leaders = await c.env.DB.prepare(`
      SELECT 
        id as user_id,
        username,
        display_name,
        total_earned,
        level,
        ratings_count,
        ROW_NUMBER() OVER (ORDER BY ${orderBy}) as position
      FROM users
      WHERE is_banned = FALSE AND total_earned > 0
      ORDER BY ${orderBy}
      LIMIT ?
    `).bind(limit).all<LeaderboardEntry>()

    return c.json<ApiResponse<{ leaders: LeaderboardEntry[], type: string }>>({
      success: true,
      data: {
        leaders: leaders.results || [],
        type
      }
    })

  } catch (error) {
    console.error('Get leaderboard error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при получении лидерборда'
    }, 500)
  }
})

// Запрос на вывод средств
userRoutes.post('/withdraw', requireAuth, async (c) => {
  try {
    const user = c.get('user') as User
    const { amount, method, details } = await c.req.json()

    // Валидация
    if (!amount || !method || !details) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Все поля обязательны для заполнения'
      }, 400)
    }

    const amountKopecks = amount * 100 // конвертируем в копейки

    if (amountKopecks < WITHDRAWAL_MINIMUM) {
      return c.json<ApiResponse>({
        success: false,
        error: `Минимальная сумма для вывода: ${formatRubles(WITHDRAWAL_MINIMUM)}`
      }, 400)
    }

    if (amountKopecks > user.balance) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Недостаточно средств на балансе'
      }, 400)
    }

    // Проверяем, нет ли уже активной заявки на вывод
    const existingWithdrawal = await c.env.DB.prepare(`
      SELECT id FROM withdrawals 
      WHERE user_id = ? AND status IN ('pending', 'processing')
    `).bind(user.id).first()

    if (existingWithdrawal) {
      return c.json<ApiResponse>({
        success: false,
        error: 'У вас уже есть активная заявка на вывод средств'
      }, 409)
    }

    // Создаем заявку на вывод
    const withdrawalResult = await c.env.DB.prepare(`
      INSERT INTO withdrawals (user_id, amount, method, details)
      VALUES (?, ?, ?, ?)
    `).bind(user.id, amountKopecks, method, JSON.stringify(details)).run()

    if (!withdrawalResult.success) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Ошибка при создании заявки на вывод'
      }, 500)
    }

    // Замораживаем средства на балансе (в реальности можно создать отдельную таблицу для замороженных средств)
    await c.env.DB.prepare(`
      UPDATE users SET balance = balance - ? WHERE id = ?
    `).bind(amountKopecks, user.id).run()

    // Создаем транзакцию
    await c.env.DB.prepare(`
      INSERT INTO transactions (user_id, type, amount, reason, reference_type, reference_id, status)
      VALUES (?, 'withdraw', ?, 'Заявка на вывод средств', 'withdrawal', ?, 'pending')
    `).bind(user.id, amountKopecks, withdrawalResult.meta.last_row_id).run()

    return c.json<ApiResponse<{ withdrawal_id: number }>>({
      success: true,
      message: 'Заявка на вывод средств создана успешно',
      data: {
        withdrawal_id: withdrawalResult.meta.last_row_id
      }
    })

  } catch (error) {
    console.error('Withdraw error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при создании заявки на вывод'
    }, 500)
  }
})

// Получить заявки на вывод пользователя
userRoutes.get('/withdrawals', requireAuth, async (c) => {
  try {
    const userId = c.get('userId') as number
    const page = parseInt(c.req.query('page') || '1')
    const limit = parseInt(c.req.query('limit') || '10')
    const offset = (page - 1) * limit

    const withdrawals = await c.env.DB.prepare(`
      SELECT * FROM withdrawals 
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `).bind(userId, limit, offset).all()

    const { total } = await c.env.DB.prepare(`
      SELECT COUNT(*) as total FROM withdrawals WHERE user_id = ?
    `).bind(userId).first<{ total: number }>() || { total: 0 }

    return c.json<ApiResponse<{ withdrawals: any[], pagination: any }>>({
      success: true,
      data: {
        withdrawals: withdrawals.results || [],
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    })

  } catch (error) {
    console.error('Get withdrawals error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при получении заявок на вывод'
    }, 500)
  }
})

// Получить статистику пользователя для дашборда
userRoutes.get('/dashboard', requireAuth, async (c) => {
  try {
    const userId = c.get('userId') as number

    // Статистика за последние 7 дней
    const weeklyStats = await c.env.DB.prepare(`
      SELECT 
        DATE(created_at) as date,
        COUNT(*) as ratings_count,
        SUM(reward_earned) as earnings
      FROM meme_ratings
      WHERE user_id = ? AND created_at >= datetime('now', '-7 days')
      GROUP BY DATE(created_at)
      ORDER BY date DESC
    `).bind(userId).all()

    // Последние оценки
    const recentRatings = await c.env.DB.prepare(`
      SELECT mr.*, m.title as meme_title
      FROM meme_ratings mr
      JOIN memes m ON mr.meme_id = m.id
      WHERE mr.user_id = ?
      ORDER BY mr.created_at DESC
      LIMIT 5
    `).bind(userId).all()

    // Прогресс до следующего уровня
    const user = c.get('user') as User
    const nextLevelExp = getNextLevelExperience(user.level)
    const progressPercent = nextLevelExp > 0 ? Math.min((user.experience / nextLevelExp) * 100, 100) : 100

    return c.json<ApiResponse<{ 
      weeklyStats: any[], 
      recentRatings: any[], 
      levelProgress: { current: number, next: number, percent: number }
    }>>({
      success: true,
      data: {
        weeklyStats: weeklyStats.results || [],
        recentRatings: recentRatings.results || [],
        levelProgress: {
          current: user.experience,
          next: nextLevelExp,
          percent: progressPercent
        }
      }
    })

  } catch (error) {
    console.error('Get dashboard error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при получении данных дашборда'
    }, 500)
  }
})