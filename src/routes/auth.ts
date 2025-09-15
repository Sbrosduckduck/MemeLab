import { Hono } from 'hono'
import { CloudflareBindings, User, LoginRequest, RegisterRequest, ApiResponse } from '../types'
import { hashPassword, verifyPassword, generateJWT, verifyJWT, isValidEmail, isValidUsername } from '../utils'

export const authRoutes = new Hono<{ Bindings: CloudflareBindings }>()

// Middleware для проверки авторизации
export async function requireAuth(c: any, next: any) {
  try {
    const authHeader = c.req.header('Authorization')
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ success: false, error: 'Требуется авторизация' }, 401)
    }

    const token = authHeader.substring(7)
    const payload = await verifyJWT(token)
    
    if (!payload || !payload.userId) {
      return c.json({ success: false, error: 'Неверный токен' }, 401)
    }

    // Проверяем существование пользователя
    const user = await c.env.DB.prepare(`
      SELECT * FROM users WHERE id = ? AND is_banned = FALSE
    `).bind(payload.userId).first<User>()

    if (!user) {
      return c.json({ success: false, error: 'Пользователь не найден' }, 401)
    }

    // Добавляем пользователя в контекст
    c.set('user', user)
    c.set('userId', user.id)

    await next()
  } catch (error) {
    console.error('Auth middleware error:', error)
    return c.json({ success: false, error: 'Ошибка авторизации' }, 401)
  }
}

// Регистрация
authRoutes.post('/register', async (c) => {
  try {
    const body: RegisterRequest = await c.req.json()
    const { email, username, password, display_name } = body

    // Валидация
    if (!email || !username || !password || !display_name) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Все поля обязательны для заполнения'
      }, 400)
    }

    if (!isValidEmail(email)) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Неверный формат email'
      }, 400)
    }

    if (!isValidUsername(username)) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Username может содержать только буквы, цифры и подчеркивание (3-20 символов)'
      }, 400)
    }

    if (password.length < 6) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Пароль должен содержать минимум 6 символов'
      }, 400)
    }

    if (display_name.trim().length < 2) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Имя должно содержать минимум 2 символа'
      }, 400)
    }

    // Проверяем уникальность email и username
    const existingUser = await c.env.DB.prepare(`
      SELECT id FROM users WHERE email = ? OR username = ?
    `).bind(email, username).first()

    if (existingUser) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Пользователь с таким email или username уже существует'
      }, 409)
    }

    // Хешируем пароль
    const passwordHash = await hashPassword(password)

    // Создаем пользователя
    const result = await c.env.DB.prepare(`
      INSERT INTO users (email, username, password_hash, display_name)
      VALUES (?, ?, ?, ?)
    `).bind(email, username, passwordHash, display_name.trim()).run()

    if (!result.success) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Ошибка при создании пользователя'
      }, 500)
    }

    const userId = result.meta.last_row_id

    // Создаем JWT токен
    const token = await generateJWT({ userId, username })

    // Получаем данные созданного пользователя
    const user = await c.env.DB.prepare(`
      SELECT id, email, username, display_name, balance, level, experience, 
             ratings_count, comments_count, analyses_count, created_at
      FROM users WHERE id = ?
    `).bind(userId).first<Omit<User, 'password_hash'>>()

    return c.json<ApiResponse<{ user: any, token: string }>>({
      success: true,
      message: 'Регистрация успешна!',
      data: { user, token }
    })

  } catch (error) {
    console.error('Registration error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при регистрации'
    }, 500)
  }
})

// Авторизация
authRoutes.post('/login', async (c) => {
  try {
    const body: LoginRequest = await c.req.json()
    const { username, password } = body

    if (!username || !password) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Username и пароль обязательны'
      }, 400)
    }

    // Ищем пользователя по username или email
    const user = await c.env.DB.prepare(`
      SELECT * FROM users 
      WHERE (username = ? OR email = ?) AND is_banned = FALSE
    `).bind(username, username).first<User>()

    if (!user) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Неверный логин или пароль'
      }, 401)
    }

    // Проверяем пароль
    const isValidPassword = await verifyPassword(password, user.password_hash)
    
    if (!isValidPassword) {
      return c.json<ApiResponse>({
        success: false,
        error: 'Неверный логин или пароль'
      }, 401)
    }

    // Обновляем время последней активности
    await c.env.DB.prepare(`
      UPDATE users SET last_activity = CURRENT_TIMESTAMP WHERE id = ?
    `).bind(user.id).run()

    // Создаем JWT токен
    const token = await generateJWT({ userId: user.id, username: user.username })

    // Возвращаем данные без пароля
    const { password_hash, ...userWithoutPassword } = user

    return c.json<ApiResponse<{ user: any, token: string }>>({
      success: true,
      message: 'Авторизация успешна!',
      data: { user: userWithoutPassword, token }
    })

  } catch (error) {
    console.error('Login error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка при авторизации'
    }, 500)
  }
})

// Проверка токена
authRoutes.get('/me', requireAuth, async (c) => {
  try {
    const user = c.get('user') as User
    
    // Возвращаем данные без пароля
    const { password_hash, ...userWithoutPassword } = user

    return c.json<ApiResponse<{ user: any }>>({
      success: true,
      data: { user: userWithoutPassword }
    })

  } catch (error) {
    console.error('Get user error:', error)
    return c.json<ApiResponse>({
      success: false,
      error: 'Ошибка получения данных пользователя'
    }, 500)
  }
})

// Выход
authRoutes.post('/logout', (c) => {
  // В JWT нет серверной сессии, просто возвращаем успех
  // Клиент должен удалить токен из localStorage
  return c.json<ApiResponse>({
    success: true,
    message: 'Успешный выход'
  })
})