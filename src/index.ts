import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { serveStatic } from 'hono/cloudflare-workers'

import { CloudflareBindings } from './types'
import { authRoutes } from './routes/auth'
import { memeRoutes } from './routes/memes'
import { userRoutes } from './routes/users'
import { adminRoutes } from './routes/admin'

const app = new Hono<{ Bindings: CloudflareBindings }>()

// CORS для API
app.use('/api/*', cors({
  origin: ['*'], // в продакшене указать конкретные домены
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
}))

// Статические файлы
app.use('/static/*', serveStatic({ root: './public' }))

// API маршруты
app.route('/api/auth', authRoutes)
app.route('/api/memes', memeRoutes)
app.route('/api/users', userRoutes)
app.route('/api/admin', adminRoutes)

// Проверка здоровья API
app.get('/api/health', async (c) => {
  try {
    // Проверяем подключение к БД
    const result = await c.env.DB.prepare('SELECT 1 as test').first()
    
    return c.json({
      success: true,
      status: 'healthy',
      database: result ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    return c.json({
      success: false,
      status: 'unhealthy',
      error: 'Database connection failed',
      timestamp: new Date().toISOString()
    }, 500)
  }
})

// Главная страница
app.get('/', (c) => {
  return c.html(`
    <!DOCTYPE html>
    <html lang="ru">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>MemeLab - Зарабатывай на анализе мемов!</title>
        <script src="https://cdn.tailwindcss.com"></script>
        <link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet">
        <script>
          tailwind.config = {
            theme: {
              extend: {
                colors: {
                  primary: '#6366f1',
                  secondary: '#8b5cf6',
                  accent: '#06b6d4',
                  success: '#10b981',
                  warning: '#f59e0b',
                  danger: '#ef4444',
                }
              }
            }
          }
        </script>
        <link href="/static/styles.css" rel="stylesheet">
    </head>
    <body class="bg-gradient-to-br from-purple-900 via-blue-900 to-indigo-900 min-h-screen">
        <!-- Навигация -->
        <nav class="bg-black/20 backdrop-blur-lg border-b border-white/10">
            <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div class="flex items-center justify-between h-16">
                    <div class="flex items-center">
                        <div class="flex-shrink-0">
                            <h1 class="text-2xl font-bold text-white">
                                <i class="fas fa-laugh-beam text-yellow-400 mr-2"></i>
                                MemeLab
                            </h1>
                        </div>
                    </div>
                    <div class="hidden md:block">
                        <div class="ml-10 flex items-baseline space-x-4" id="nav-menu">
                            <!-- Навигация будет добавлена через JS -->
                        </div>
                    </div>
                    <div class="md:hidden">
                        <button id="mobile-menu-btn" class="text-white hover:text-yellow-400">
                            <i class="fas fa-bars text-xl"></i>
                        </button>
                    </div>
                </div>
            </div>
        </nav>

        <!-- Основной контент -->
        <main class="min-h-screen">
            <!-- Загрузочный экран -->
            <div id="loading" class="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 hidden">
                <div class="text-center text-white">
                    <i class="fas fa-spinner fa-spin text-4xl mb-4 text-yellow-400"></i>
                    <p class="text-xl">Загрузка...</p>
                </div>
            </div>

            <!-- Контейнер для динамического контента -->
            <div id="app-container">
                <!-- Стартовый экран -->
                <div id="welcome-screen" class="container mx-auto px-4 py-12">
                    <div class="text-center mb-12">
                        <h2 class="text-5xl font-bold text-white mb-6">
                            🎭 Зарабатывай на анализе мемов! 🎭
                        </h2>
                        <p class="text-xl text-blue-200 mb-8 max-w-3xl mx-auto">
                            Присоединяйся к сообществу ценителей мемов! Оценивай, комментируй, анализируй - 
                            и получай реальные деньги за свою экспертизу в мемологии.
                        </p>
                        
                        <div class="grid md:grid-cols-3 gap-8 mb-12">
                            <div class="bg-white/10 backdrop-blur-lg rounded-xl p-6 border border-white/20">
                                <i class="fas fa-star text-4xl text-yellow-400 mb-4"></i>
                                <h3 class="text-xl font-semibold text-white mb-2">Оценивай мемы</h3>
                                <p class="text-blue-200">1 ₽ за каждую оценку мема от 1 до 10 баллов</p>
                            </div>
                            
                            <div class="bg-white/10 backdrop-blur-lg rounded-xl p-6 border border-white/20">
                                <i class="fas fa-comment text-4xl text-green-400 mb-4"></i>
                                <h3 class="text-xl font-semibold text-white mb-2">Пиши комментарии</h3>
                                <p class="text-blue-200">2 ₽ за каждый комментарий от 50 символов</p>
                            </div>
                            
                            <div class="bg-white/10 backdrop-blur-lg rounded-xl p-6 border border-white/20">
                                <i class="fas fa-microscope text-4xl text-purple-400 mb-4"></i>
                                <h3 class="text-xl font-semibold text-white mb-2">Анализируй</h3>
                                <p class="text-blue-200">5 ₽ за детальный анализ мема</p>
                            </div>
                        </div>

                        <div class="flex justify-center space-x-4">
                            <button onclick="app.showLogin()" class="bg-primary hover:bg-primary/80 text-white px-8 py-3 rounded-lg font-semibold transition-all transform hover:scale-105 shadow-lg">
                                <i class="fas fa-sign-in-alt mr-2"></i>
                                Войти
                            </button>
                            <button onclick="app.showRegister()" class="bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white px-8 py-3 rounded-lg font-semibold transition-all transform hover:scale-105 shadow-lg">
                                <i class="fas fa-user-plus mr-2"></i>
                                Регистрация
                            </button>
                        </div>
                        
                        <div class="mt-8">
                            <button onclick="app.showDemo()" class="text-yellow-400 hover:text-yellow-300 underline">
                                <i class="fas fa-play mr-1"></i>
                                Попробовать демо без регистрации
                            </button>
                        </div>
                    </div>
                    
                    <!-- Статистика -->
                    <div class="bg-white/5 backdrop-blur-lg rounded-xl p-8 border border-white/10">
                        <h3 class="text-2xl font-bold text-white text-center mb-6">📊 Статистика проекта</h3>
                        <div class="grid md:grid-cols-4 gap-6">
                            <div class="text-center">
                                <div class="text-3xl font-bold text-yellow-400" id="stats-users">∞</div>
                                <div class="text-blue-200">Пользователей</div>
                            </div>
                            <div class="text-center">
                                <div class="text-3xl font-bold text-green-400" id="stats-memes">∞</div>
                                <div class="text-blue-200">Мемов</div>
                            </div>
                            <div class="text-center">
                                <div class="text-3xl font-bold text-purple-400" id="stats-ratings">∞</div>
                                <div class="text-blue-200">Оценок</div>
                            </div>
                            <div class="text-center">
                                <div class="text-3xl font-bold text-pink-400" id="stats-earned">∞ ₽</div>
                                <div class="text-blue-200">Выплачено</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </main>

        <!-- JavaScript приложения -->
        <script src="https://cdn.jsdelivr.net/npm/axios@1.6.0/dist/axios.min.js"></script>
        <script src="/static/app.js"></script>
    </body>
    </html>
  `)
})

// 404 обработчик
app.notFound((c) => {
  return c.json({
    success: false,
    error: 'Not Found',
    message: 'Запрашиваемый ресурс не найден'
  }, 404)
})

// Обработчик ошибок
app.onError((err, c) => {
  console.error('Application error:', err)
  
  return c.json({
    success: false,
    error: 'Internal Server Error',
    message: 'Произошла внутренняя ошибка сервера'
  }, 500)
})

export default app