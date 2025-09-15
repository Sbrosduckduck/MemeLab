import { Hono } from 'hono'
import { CloudflareBindings, Meme, MemeRating, RateMemeRequest, ApiResponse, REWARDS } from '../types'
import { requireAuth } from './auth'
import { isValidRating, isValidCommentForReward, isValidAnalysisForReward, calculateLevel } from '../utils'

export const memeRoutes = new Hono<{ Bindings: CloudflareBindings }>()

// Получить список мемов с пагинацией
memeRoutes.get('/', async (c) => {
  try {
    const page = parseInt(c.req.query('page') || '1')
    const limit = parseInt(c.req.query('limit') || '12')
    const category = c.req.query('category') || ''
    const offset = (page - 1) * limit

    let query = `
      SELECT m.*, u.display_name as uploaded_by_name
      FROM memes m
      LEFT JOIN users u ON m.uploaded_by = u.id
      WHERE m.is_active = TRUE
    `
    const params: any[] = []

    if (category) {
      query += ` AND m.category = ?`
      params.push(category)
    }

    query += ` ORDER BY m.created_at DESC LIMIT ? OFFSET ?`
    params.push(limit, offset)

    const memes = await c.env.DB.prepare(query).bind(...params).all<Meme & { uploaded_by_name: string }>()

    // Получаем общее количество мемов
    let countQuery = `SELECT COUNT(*) as total FROM memes WHERE is_active = TRUE`
    const countParams: any[] = []
    
    if (category) {
      countQuery += ` AND category = ?`
      countParams.push(category)
    }

    const { total } = await c.env.DB.prepare(countQuery).bind(...countParams).first<{ total: number }>() || { total: 0 }

    return c.json<ApiResponse<{ memes: any[], pagination: any }>>({
      success: true,
      data: {
        memes: memes.results || [],
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    })

  } catch (error) {
    console.error('Get memes error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при получении мемов'
    }, 500)
  }
})

// Получить мем для оценки (случайный, который пользователь еще не оценивал)
memeRoutes.get('/random', requireAuth, async (c) => {
  try {
    const userId = c.get('userId') as number

    // Получаем случайный мем, который пользователь еще не оценивал
    const meme = await c.env.DB.prepare(`
      SELECT m.*, u.display_name as uploaded_by_name
      FROM memes m
      LEFT JOIN users u ON m.uploaded_by = u.id
      WHERE m.is_active = TRUE 
      AND m.id NOT IN (
        SELECT meme_id FROM meme_ratings WHERE user_id = ?
      )
      ORDER BY RANDOM()
      LIMIT 1
    `).bind(userId).first<Meme & { uploaded_by_name: string }>()

    if (!meme) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Нет доступных мемов для оценки'
      })
    }

    return c.json<ApiResponse<{ meme: any }>>({
      success: true,
      data: { meme }
    })

  } catch (error) {
    console.error('Get random meme error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при получении мема'
    }, 500)
  }
})

// Получить конкретный мем
memeRoutes.get('/:id', async (c) => {
  try {
    const memeId = parseInt(c.req.param('id'))
    
    if (!memeId) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Неверный ID мема'
      }, 400)
    }

    // Получаем мем с информацией об авторе
    const meme = await c.env.DB.prepare(`
      SELECT m.*, u.display_name as uploaded_by_name
      FROM memes m
      LEFT JOIN users u ON m.uploaded_by = u.id
      WHERE m.id = ? AND m.is_active = TRUE
    `).bind(memeId).first<Meme & { uploaded_by_name: string }>()

    if (!meme) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Мем не найден'
      }, 404)
    }

    // Получаем последние оценки и комментарии
    const ratings = await c.env.DB.prepare(`
      SELECT mr.*, u.display_name, u.level
      FROM meme_ratings mr
      LEFT JOIN users u ON mr.user_id = u.id
      WHERE mr.meme_id = ?
      ORDER BY mr.created_at DESC
      LIMIT 10
    `).bind(memeId).all<MemeRating & { display_name: string, level: number }>()

    return c.json<ApiResponse<{ meme: any, ratings: any[] }>>({
      success: true,
      data: {
        meme,
        ratings: ratings.results || []
      }
    })

  } catch (error) {
    console.error('Get meme error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при получении мема'
    }, 500)
  }
})

// Оценить мем
memeRoutes.post('/:id/rate', requireAuth, async (c) => {
  try {
    const memeId = parseInt(c.req.param('id'))
    const userId = c.get('userId') as number
    const body: RateMemeRequest = await c.req.json()
    const { rating, comment, analysis } = body

    if (!memeId) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Неверный ID мема'
      }, 400)
    }

    if (!isValidRating(rating)) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Рейтинг должен быть от 1 до 10'
      }, 400)
    }

    // Проверяем, что мем существует и активен
    const meme = await c.env.DB.prepare(`
      SELECT id FROM memes WHERE id = ? AND is_active = TRUE
    `).bind(memeId).first()

    if (!meme) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Мем не найден'
      }, 404)
    }

    // Проверяем, что пользователь еще не оценивал этот мем
    const existingRating = await c.env.DB.prepare(`
      SELECT id FROM meme_ratings WHERE user_id = ? AND meme_id = ?
    `).bind(userId, memeId).first()

    if (existingRating) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Вы уже оценивали этот мем'
      }, 409)
    }

    // Начинаем транзакцию
    const startTime = Date.now()

    // Рассчитываем награду
    let totalReward = REWARDS.RATING // базовая награда за оценку

    if (comment && isValidCommentForReward(comment)) {
      totalReward += REWARDS.COMMENT
    }

    if (analysis && isValidAnalysisForReward(analysis)) {
      totalReward += REWARDS.ANALYSIS
    }

    // Создаем оценку
    const ratingResult = await c.env.DB.prepare(`
      INSERT INTO meme_ratings (user_id, meme_id, rating, comment, analysis, reward_earned)
      VALUES (?, ?, ?, ?, ?, ?)
    `).bind(userId, memeId, rating, comment || null, analysis || null, totalReward).run()

    if (!ratingResult.success) {
      throw new Error('Failed to create rating')
    }

    const ratingId = ratingResult.meta.last_row_id

    // Создаем транзакции для каждого типа награды
    const transactions = []
    
    // Основная оценка
    transactions.push(c.env.DB.prepare(`
      INSERT INTO transactions (user_id, type, amount, reason, reference_type, reference_id)
      VALUES (?, 'earn', ?, 'Оценка мема', 'rating', ?)
    `).bind(userId, REWARDS.RATING, ratingId))

    if (comment && isValidCommentForReward(comment)) {
      transactions.push(c.env.DB.prepare(`
        INSERT INTO transactions (user_id, type, amount, reason, reference_type, reference_id)
        VALUES (?, 'earn', ?, 'Комментарий к мему', 'comment', ?)
      `).bind(userId, REWARDS.COMMENT, ratingId))
    }

    if (analysis && isValidAnalysisForReward(analysis)) {
      transactions.push(c.env.DB.prepare(`
        INSERT INTO transactions (user_id, type, amount, reason, reference_type, reference_id)
        VALUES (?, 'earn', ?, 'Анализ мема', 'analysis', ?)
      `).bind(userId, REWARDS.ANALYSIS, ratingId))
    }

    // Выполняем все транзакции
    await Promise.all(transactions.map(t => t.run()))

    // Обновляем баланс и статистику пользователя
    await c.env.DB.prepare(`
      UPDATE users SET 
        balance = balance + ?,
        total_earned = total_earned + ?,
        experience = experience + ?,
        ratings_count = ratings_count + 1,
        comments_count = comments_count + ?,
        analyses_count = analyses_count + ?,
        last_activity = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(
      totalReward, 
      totalReward, 
      totalReward, // опыт = заработок
      comment && isValidCommentForReward(comment) ? 1 : 0,
      analysis && isValidAnalysisForReward(analysis) ? 1 : 0,
      userId
    ).run()

    // Обновляем статистику мема
    await c.env.DB.prepare(`
      UPDATE memes SET 
        total_ratings = total_ratings + 1,
        average_rating = (
          SELECT AVG(rating) FROM meme_ratings WHERE meme_id = ?
        ),
        total_comments = total_comments + ?,
        total_analyses = total_analyses + ?
      WHERE id = ?
    `).bind(
      memeId,
      comment && isValidCommentForReward(comment) ? 1 : 0,
      analysis && isValidAnalysisForReward(analysis) ? 1 : 0,
      memeId
    ).run()

    // Получаем обновленные данные пользователя для проверки уровня
    const updatedUser = await c.env.DB.prepare(`
      SELECT level, experience FROM users WHERE id = ?
    `).bind(userId).first<{ level: number, experience: number }>()

    let leveledUp = false
    if (updatedUser) {
      const newLevel = calculateLevel(updatedUser.experience)
      if (newLevel > updatedUser.level) {
        await c.env.DB.prepare(`
          UPDATE users SET level = ? WHERE id = ?
        `).bind(newLevel, userId).run()
        leveledUp = true
      }
    }

    const processingTime = Date.now() - startTime

    return c.json<ApiResponse<{ reward: number, leveledUp: boolean, processingTime: number }>>({
      success: true,
      message: 'Оценка успешно добавлена!',
      data: {
        reward: totalReward,
        leveledUp,
        processingTime
      }
    })

  } catch (error) {
    console.error('Rate meme error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при добавлении оценки'
    }, 500)
  }
})

// Получить категории мемов
memeRoutes.get('/categories', async (c) => {
  try {
    const categories = await c.env.DB.prepare(`
      SELECT category, COUNT(*) as count
      FROM memes 
      WHERE is_active = TRUE
      GROUP BY category
      ORDER BY count DESC
    `).all<{ category: string, count: number }>()

    return c.json<ApiResponse<{ categories: any[] }>>({
      success: true,
      data: {
        categories: categories.results || []
      }
    })

  } catch (error) {
    console.error('Get categories error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при получении категорий'
    }, 500)
  }
})