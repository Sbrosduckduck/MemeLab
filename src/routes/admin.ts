import { Hono } from 'hono'
import { CloudflareBindings, User, UploadMemeRequest, ApiResponse } from '../types'
import { requireAuth } from './auth'

export const adminRoutes = new Hono<{ Bindings: CloudflareBindings }>()

// Middleware для проверки прав администратора
async function requireAdmin(c: any, next: any) {
  try {
    const user = c.get('user') as User
    
    if (!user || !user.is_admin) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Нет прав администратора'
      }, 403)
    }

    await next()
  } catch (error) {
    console.error('Admin middleware error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка проверки прав администратора'
    }, 500)
  }
}

// Применяем middleware ко всем админ маршрутам
adminRoutes.use('*', requireAuth, requireAdmin)

// Загрузить новый мем
adminRoutes.post('/memes', async (c) => {
  try {
    const user = c.get('user') as User
    const body: UploadMemeRequest = await c.req.json()
    const { title, description, image_url, category } = body

    // Валидация
    if (!title || !image_url) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Название и ссылка на изображение обязательны'
      }, 400)
    }

    if (title.trim().length < 3) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Название должно содержать минимум 3 символа'
      }, 400)
    }

    // Проверяем, что URL изображения валидный
    try {
      new URL(image_url)
    } catch {
      return c.json<ApiResponse>({
        success: false,
        error: 'Неверный формат URL изображения'
      }, 400)
    }

    // Создаем мем
    const result = await c.env.DB.prepare(`
      INSERT INTO memes (title, description, image_url, category, uploaded_by)
      VALUES (?, ?, ?, ?, ?)
    `).bind(
      title.trim(),
      description?.trim() || null,
      image_url,
      category || 'general',
      user.id
    ).run()

    if (!result.success) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Ошибка при загрузке мема'
      }, 500)
    }

    // Получаем созданный мем
    const meme = await c.env.DB.prepare(`
      SELECT m.*, u.display_name as uploaded_by_name
      FROM memes m
      LEFT JOIN users u ON m.uploaded_by = u.id
      WHERE m.id = ?
    `).bind(result.meta.last_row_id).first()

    return c.json<ApiResponse<{ meme: any }>>({
      success: true,
      message: 'Мем успешно загружен!',
      data: { meme }
    })

  } catch (error) {
    console.error('Upload meme error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при загрузке мема'
    }, 500)
  }
})

// Получить все мемы для администрирования
adminRoutes.get('/memes', async (c) => {
  try {
    const page = parseInt(c.req.query('page') || '1')
    const limit = parseInt(c.req.query('limit') || '20')
    const status = c.req.query('status') || 'all' // all, active, inactive
    const offset = (page - 1) * limit

    let query = `
      SELECT m.*, u.display_name as uploaded_by_name
      FROM memes m
      LEFT JOIN users u ON m.uploaded_by = u.id
    `
    const params: any[] = []

    if (status === 'active') {
      query += ` WHERE m.is_active = TRUE`
    } else if (status === 'inactive') {
      query += ` WHERE m.is_active = FALSE`
    }

    query += ` ORDER BY m.created_at DESC LIMIT ? OFFSET ?`
    params.push(limit, offset)

    const memes = await c.env.DB.prepare(query).bind(...params).all()

    // Получаем общее количество мемов
    let countQuery = `SELECT COUNT(*) as total FROM memes`
    const countParams: any[] = []
    
    if (status === 'active') {
      countQuery += ` WHERE is_active = TRUE`
    } else if (status === 'inactive') {
      countQuery += ` WHERE is_active = FALSE`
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
    console.error('Get admin memes error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при получении мемов'
    }, 500)
  }
})

// Изменить статус мема (активировать/деактивировать)
adminRoutes.patch('/memes/:id/status', async (c) => {
  try {
    const memeId = parseInt(c.req.param('id'))
    const { is_active } = await c.req.json()

    if (!memeId) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Неверный ID мема'
      }, 400)
    }

    if (typeof is_active !== 'boolean') {
      return c.json<ApiResponse>({
        success: false,
        error: 'Поле is_active должно быть булевым'
      }, 400)
    }

    // Обновляем статус мема
    const result = await c.env.DB.prepare(`
      UPDATE memes SET is_active = ? WHERE id = ?
    `).bind(is_active, memeId).run()

    if (!result.success) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Ошибка при обновлении статуса мема'
      }, 500)
    }

    return c.json<ApiResponse>({
      success: true,
      message: `Мем ${is_active ? 'активирован' : 'деактивирован'}`
    })

  } catch (error) {
    console.error('Update meme status error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при обновлении статуса мема'
    }, 500)
  }
})

// Удалить мем
adminRoutes.delete('/memes/:id', async (c) => {
  try {
    const memeId = parseInt(c.req.param('id'))

    if (!memeId) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Неверный ID мема'
      }, 400)
    }

    // Проверяем, что мем существует
    const meme = await c.env.DB.prepare(`
      SELECT id FROM memes WHERE id = ?
    `).bind(memeId).first()

    if (!meme) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Мем не найден'
      }, 404)
    }

    // Удаляем связанные оценки (каскадное удаление)
    await c.env.DB.prepare(`
      DELETE FROM meme_ratings WHERE meme_id = ?
    `).bind(memeId).run()

    // Удаляем мем
    const result = await c.env.DB.prepare(`
      DELETE FROM memes WHERE id = ?
    `).bind(memeId).run()

    if (!result.success) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Ошибка при удалении мема'
      }, 500)
    }

    return c.json<ApiResponse>({
      success: true,
      message: 'Мем успешно удален'
    })

  } catch (error) {
    console.error('Delete meme error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при удалении мема'
    }, 500)
  }
})

// Получить статистику для админпанели
adminRoutes.get('/stats', async (c) => {
  try {
    // Общая статистика
    const totalStats = await c.env.DB.prepare(`
      SELECT 
        (SELECT COUNT(*) FROM users WHERE is_banned = FALSE) as total_users,
        (SELECT COUNT(*) FROM memes WHERE is_active = TRUE) as total_memes,
        (SELECT COUNT(*) FROM meme_ratings) as total_ratings,
        (SELECT COALESCE(SUM(total_earned), 0) FROM users) as total_earned,
        (SELECT COUNT(*) FROM withdrawals WHERE status = 'pending') as pending_withdrawals
    `).first()

    // Статистика по дням за последние 30 дней
    const dailyStats = await c.env.DB.prepare(`
      SELECT 
        DATE(created_at) as date,
        COUNT(*) as count
      FROM users
      WHERE created_at >= datetime('now', '-30 days')
      GROUP BY DATE(created_at)
      ORDER BY date DESC
      LIMIT 30
    `).all()

    // Топ пользователей по заработку
    const topEarners = await c.env.DB.prepare(`
      SELECT username, display_name, total_earned, ratings_count
      FROM users
      WHERE total_earned > 0 AND is_banned = FALSE
      ORDER BY total_earned DESC
      LIMIT 10
    `).all()

    // Популярные мемы
    const popularMemes = await c.env.DB.prepare(`
      SELECT m.title, m.total_ratings, m.average_rating, u.display_name as uploaded_by_name
      FROM memes m
      LEFT JOIN users u ON m.uploaded_by = u.id
      WHERE m.is_active = TRUE AND m.total_ratings > 0
      ORDER BY m.total_ratings DESC
      LIMIT 10
    `).all()

    return c.json<ApiResponse<{
      totalStats: any,
      dailyStats: any[],
      topEarners: any[],
      popularMemes: any[]
    }>>({
      success: true,
      data: {
        totalStats,
        dailyStats: dailyStats.results || [],
        topEarners: topEarners.results || [],
        popularMemes: popularMemes.results || []
      }
    })

  } catch (error) {
    console.error('Get admin stats error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при получении статистики'
    }, 500)
  }
})

// Получить заявки на вывод для обработки
adminRoutes.get('/withdrawals', async (c) => {
  try {
    const status = c.req.query('status') || 'pending'
    const page = parseInt(c.req.query('page') || '1')
    const limit = parseInt(c.req.query('limit') || '20')
    const offset = (page - 1) * limit

    const withdrawals = await c.env.DB.prepare(`
      SELECT w.*, u.username, u.display_name, u.email
      FROM withdrawals w
      JOIN users u ON w.user_id = u.id
      WHERE w.status = ?
      ORDER BY w.created_at ASC
      LIMIT ? OFFSET ?
    `).bind(status, limit, offset).all()

    const { total } = await c.env.DB.prepare(`
      SELECT COUNT(*) as total FROM withdrawals WHERE status = ?
    `).bind(status).first<{ total: number }>() || { total: 0 }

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
    console.error('Get admin withdrawals error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при получении заявок на вывод'
    }, 500)
  }
})

// Обработать заявку на вывод
adminRoutes.patch('/withdrawals/:id', async (c) => {
  try {
    const withdrawalId = parseInt(c.req.param('id'))
    const user = c.get('user') as User
    const { status, admin_notes } = await c.req.json()

    if (!withdrawalId) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Неверный ID заявки'
      }, 400)
    }

    if (!['processing', 'completed', 'rejected'].includes(status)) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Неверный статус заявки'
      }, 400)
    }

    // Получаем заявку
    const withdrawal = await c.env.DB.prepare(`
      SELECT * FROM withdrawals WHERE id = ?
    `).bind(withdrawalId).first()

    if (!withdrawal) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Заявка не найдена'
      }, 404)
    }

    // Обновляем заявку
    await c.env.DB.prepare(`
      UPDATE withdrawals 
      SET status = ?, admin_notes = ?, processed_by = ?, processed_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(status, admin_notes || null, user.id, withdrawalId).run()

    // Если заявка отклонена, возвращаем средства пользователю
    if (status === 'rejected') {
      await c.env.DB.prepare(`
        UPDATE users SET balance = balance + ? WHERE id = ?
      `).bind(withdrawal.amount, withdrawal.user_id).run()
    }

    // Обновляем статус транзакции
    await c.env.DB.prepare(`
      UPDATE transactions 
      SET status = ? 
      WHERE reference_type = 'withdrawal' AND reference_id = ?
    `).bind(status === 'completed' ? 'completed' : status === 'rejected' ? 'failed' : 'pending', withdrawalId).run()

    return c.json<ApiResponse>({
      success: true,
      message: `Заявка ${status === 'completed' ? 'одобрена' : status === 'rejected' ? 'отклонена' : 'взята в обработку'}`
    })

  } catch (error) {
    console.error('Process withdrawal error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при обработке заявки'
    }, 500)
  }
})