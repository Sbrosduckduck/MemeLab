// MemeLab Frontend Application

class MemeLab {
  constructor() {
    this.API_BASE = '/api'
    this.currentUser = null
    this.token = localStorage.getItem('memelab_token')
    this.currentPage = 'welcome'
    this.memes = []
    this.currentMeme = null
    
    // Настройка axios
    this.setupAxios()
    
    // Инициализация приложения
    this.init()
  }

  setupAxios() {
    // Добавляем токен к каждому запросу
    axios.interceptors.request.use(
      (config) => {
        if (this.token) {
          config.headers.Authorization = `Bearer ${this.token}`
        }
        return config
      },
      (error) => Promise.reject(error)
    )

    // Обрабатываем ошибки авторизации
    axios.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response?.status === 401) {
          this.logout()
        }
        return Promise.reject(error)
      }
    )
  }

  async init() {
    console.log('🚀 Инициализация MemeLab...')
    
    // Если есть токен, проверяем авторизацию
    if (this.token) {
      try {
        await this.checkAuth()
        this.showDashboard()
      } catch (error) {
        console.log('Токен недействителен, показываем welcome screen')
        this.logout()
      }
    }

    // Загружаем статистику для главной страницы
    this.loadWelcomeStats()

    // Настраиваем мобильное меню
    this.setupMobileMenu()
  }

  async checkAuth() {
    try {
      const response = await axios.get(`${this.API_BASE}/auth/me`)
      if (response.data.success) {
        this.currentUser = response.data.data.user
        this.updateNavigation()
        return true
      }
    } catch (error) {
      console.error('Ошибка проверки авторизации:', error)
      throw error
    }
  }

  setupMobileMenu() {
    const mobileBtn = document.getElementById('mobile-menu-btn')
    if (mobileBtn) {
      mobileBtn.addEventListener('click', () => {
        // Логика мобильного меню
        console.log('Мобильное меню')
      })
    }
  }

  updateNavigation() {
    const navMenu = document.getElementById('nav-menu')
    if (!navMenu) return

    if (this.currentUser) {
      navMenu.innerHTML = `
        <button onclick="app.showDashboard()" class="text-white hover:text-yellow-400 px-3 py-2 rounded-md text-sm font-medium">
          <i class="fas fa-tachometer-alt mr-1"></i> Панель
        </button>
        <button onclick="app.showMemes()" class="text-white hover:text-yellow-400 px-3 py-2 rounded-md text-sm font-medium">
          <i class="fas fa-images mr-1"></i> Мемы
        </button>
        <button onclick="app.showLeaderboard()" class="text-white hover:text-yellow-400 px-3 py-2 rounded-md text-sm font-medium">
          <i class="fas fa-trophy mr-1"></i> Рейтинг
        </button>
        ${this.currentUser.is_admin ? `
          <button onclick="app.showAdmin()" class="text-yellow-400 hover:text-yellow-300 px-3 py-2 rounded-md text-sm font-medium">
            <i class="fas fa-cogs mr-1"></i> Админ
          </button>
        ` : ''}
        <div class="flex items-center space-x-4">
          <div class="balance-display">
            <i class="fas fa-coins mr-1"></i>
            ${this.formatRubles(this.currentUser.balance)}
          </div>
          <div class="level-badge">
            ${this.currentUser.level}
          </div>
          <button onclick="app.showProfile()" class="text-white hover:text-yellow-400">
            <i class="fas fa-user mr-1"></i> ${this.currentUser.display_name}
          </button>
          <button onclick="app.logout()" class="text-red-400 hover:text-red-300">
            <i class="fas fa-sign-out-alt"></i>
          </button>
        </div>
      `
    } else {
      navMenu.innerHTML = `
        <button onclick="app.showLogin()" class="text-white hover:text-yellow-400 px-3 py-2 rounded-md text-sm font-medium">
          <i class="fas fa-sign-in-alt mr-1"></i> Войти
        </button>
        <button onclick="app.showRegister()" class="text-white hover:text-yellow-400 px-3 py-2 rounded-md text-sm font-medium">
          <i class="fas fa-user-plus mr-1"></i> Регистрация
        </button>
      `
    }
  }

  async loadWelcomeStats() {
    try {
      // Получаем статистику для welcome screen
      const [healthResponse] = await Promise.all([
        axios.get(`${this.API_BASE}/health`)
      ])

      if (healthResponse.data.success) {
        // Обновляем статистику на главной странице
        document.getElementById('stats-users').textContent = '🚀'
        document.getElementById('stats-memes').textContent = '🎭'
        document.getElementById('stats-ratings').textContent = '⭐'
        document.getElementById('stats-earned').textContent = '💰'
      }
    } catch (error) {
      console.error('Ошибка загрузки статистики:', error)
    }
  }

  showLoading() {
    document.getElementById('loading').classList.remove('hidden')
  }

  hideLoading() {
    document.getElementById('loading').classList.add('hidden')
  }

  showToast(message, type = 'info') {
    const toast = document.createElement('div')
    toast.className = `toast ${type} show`
    toast.innerHTML = `
      <div class="flex items-center justify-between">
        <span>${message}</span>
        <button onclick="this.parentElement.parentElement.remove()" class="ml-4 text-white hover:text-gray-300">
          <i class="fas fa-times"></i>
        </button>
      </div>
    `
    
    document.body.appendChild(toast)
    
    setTimeout(() => {
      toast.classList.remove('show')
      setTimeout(() => toast.remove(), 300)
    }, 5000)
  }

  formatRubles(kopecks) {
    const rubles = kopecks / 100
    return `${rubles.toFixed(rubles % 1 === 0 ? 0 : 2)} ₽`
  }

  showWelcome() {
    this.currentPage = 'welcome'
    document.getElementById('app-container').innerHTML = `
      <div id="welcome-screen" class="container mx-auto px-4 py-12">
        <!-- Welcome content будет здесь -->
      </div>
    `
  }

  showLogin() {
    this.currentPage = 'login'
    document.getElementById('app-container').innerHTML = `
      <div class="container mx-auto px-4 py-12 max-w-md">
        <div class="glass rounded-2xl p-8">
          <h2 class="text-3xl font-bold text-white text-center mb-8">
            <i class="fas fa-sign-in-alt text-yellow-400 mr-2"></i>
            Вход в MemeLab
          </h2>
          
          <form id="login-form" class="space-y-6">
            <div>
              <label class="block text-blue-200 text-sm font-medium mb-2">
                Username или Email
              </label>
              <input type="text" id="login-username" required
                class="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-gray-300 focus:outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400/50"
                placeholder="Введите username или email">
            </div>
            
            <div>
              <label class="block text-blue-200 text-sm font-medium mb-2">
                Пароль
              </label>
              <input type="password" id="login-password" required
                class="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-gray-300 focus:outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400/50"
                placeholder="Введите пароль">
            </div>
            
            <button type="submit" 
              class="w-full bg-gradient-to-r from-yellow-400 to-orange-500 hover:from-yellow-500 hover:to-orange-600 text-black font-semibold py-3 px-6 rounded-lg transition-all transform hover:scale-105">
              <i class="fas fa-sign-in-alt mr-2"></i>
              Войти
            </button>
          </form>
          
          <div class="mt-6 text-center">
            <button onclick="app.showRegister()" class="text-yellow-400 hover:text-yellow-300 underline">
              Нет аккаунта? Зарегистрироваться
            </button>
          </div>
          
          <div class="mt-4 text-center">
            <button onclick="app.showWelcome()" class="text-blue-300 hover:text-blue-200 underline text-sm">
              ← Назад на главную
            </button>
          </div>
        </div>
      </div>
    `
    
    // Обработчик формы входа
    document.getElementById('login-form').addEventListener('submit', async (e) => {
      e.preventDefault()
      await this.handleLogin()
    })
  }

  async handleLogin() {
    const username = document.getElementById('login-username').value.trim()
    const password = document.getElementById('login-password').value
    
    if (!username || !password) {
      this.showToast('Заполните все поля', 'error')
      return
    }

    this.showLoading()
    
    try {
      const response = await axios.post(`${this.API_BASE}/auth/login`, {
        username,
        password
      })

      if (response.data.success) {
        this.token = response.data.data.token
        this.currentUser = response.data.data.user
        localStorage.setItem('memelab_token', this.token)
        
        this.showToast('Добро пожаловать в MemeLab! 🎉', 'success')
        this.showDashboard()
      } else {
        this.showToast(response.data.error || 'Ошибка входа', 'error')
      }
    } catch (error) {
      console.error('Login error:', error)
      const message = error.response?.data?.error || 'Ошибка при входе'
      this.showToast(message, 'error')
    } finally {
      this.hideLoading()
    }
  }

  showRegister() {
    this.currentPage = 'register'
    document.getElementById('app-container').innerHTML = `
      <div class="container mx-auto px-4 py-12 max-w-md">
        <div class="glass rounded-2xl p-8">
          <h2 class="text-3xl font-bold text-white text-center mb-8">
            <i class="fas fa-user-plus text-yellow-400 mr-2"></i>
            Регистрация
          </h2>
          
          <form id="register-form" class="space-y-6">
            <div>
              <label class="block text-blue-200 text-sm font-medium mb-2">
                Email
              </label>
              <input type="email" id="register-email" required
                class="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-gray-300 focus:outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400/50"
                placeholder="your@email.com">
            </div>
            
            <div>
              <label class="block text-blue-200 text-sm font-medium mb-2">
                Username
              </label>
              <input type="text" id="register-username" required
                class="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-gray-300 focus:outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400/50"
                placeholder="username">
            </div>
            
            <div>
              <label class="block text-blue-200 text-sm font-medium mb-2">
                Имя для отображения
              </label>
              <input type="text" id="register-display-name" required
                class="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-gray-300 focus:outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400/50"
                placeholder="Ваше имя">
            </div>
            
            <div>
              <label class="block text-blue-200 text-sm font-medium mb-2">
                Пароль
              </label>
              <input type="password" id="register-password" required
                class="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-gray-300 focus:outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400/50"
                placeholder="Минимум 6 символов">
            </div>
            
            <button type="submit" 
              class="w-full bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white font-semibold py-3 px-6 rounded-lg transition-all transform hover:scale-105">
              <i class="fas fa-user-plus mr-2"></i>
              Создать аккаунт
            </button>
          </form>
          
          <div class="mt-6 text-center">
            <button onclick="app.showLogin()" class="text-yellow-400 hover:text-yellow-300 underline">
              Уже есть аккаунт? Войти
            </button>
          </div>
          
          <div class="mt-4 text-center">
            <button onclick="app.showWelcome()" class="text-blue-300 hover:text-blue-200 underline text-sm">
              ← Назад на главную
            </button>
          </div>
        </div>
      </div>
    `
    
    // Обработчик формы регистрации
    document.getElementById('register-form').addEventListener('submit', async (e) => {
      e.preventDefault()
      await this.handleRegister()
    })
  }

  async handleRegister() {
    const email = document.getElementById('register-email').value.trim()
    const username = document.getElementById('register-username').value.trim()
    const displayName = document.getElementById('register-display-name').value.trim()
    const password = document.getElementById('register-password').value
    
    if (!email || !username || !displayName || !password) {
      this.showToast('Заполните все поля', 'error')
      return
    }

    if (password.length < 6) {
      this.showToast('Пароль должен содержать минимум 6 символов', 'error')
      return
    }

    this.showLoading()
    
    try {
      const response = await axios.post(`${this.API_BASE}/auth/register`, {
        email,
        username,
        password,
        display_name: displayName
      })

      if (response.data.success) {
        this.token = response.data.data.token
        this.currentUser = response.data.data.user
        localStorage.setItem('memelab_token', this.token)
        
        this.showToast('Добро пожаловать в MemeLab! 🎉 Начинайте зарабатывать!', 'success')
        this.showDashboard()
      } else {
        this.showToast(response.data.error || 'Ошибка регистрации', 'error')
      }
    } catch (error) {
      console.error('Register error:', error)
      const message = error.response?.data?.error || 'Ошибка при регистрации'
      this.showToast(message, 'error')
    } finally {
      this.hideLoading()
    }
  }

  async showDashboard() {
    if (!this.currentUser) {
      this.showLogin()
      return
    }

    this.currentPage = 'dashboard'
    this.updateNavigation()
    
    this.showLoading()
    
    try {
      // Загружаем данные дашборда
      const [profileResponse, dashboardResponse] = await Promise.all([
        axios.get(`${this.API_BASE}/users/profile`),
        axios.get(`${this.API_BASE}/users/dashboard`)
      ])

      const profile = profileResponse.data.data
      const dashboard = dashboardResponse.data.data

      document.getElementById('app-container').innerHTML = `
        <div class="container mx-auto px-4 py-8">
          <!-- Приветствие -->
          <div class="mb-8 text-center">
            <h1 class="text-4xl font-bold text-white mb-4">
              Привет, ${profile.user.display_name}! 👋
            </h1>
            <p class="text-blue-200 text-lg">
              Готов зарабатывать на анализе мемов?
            </p>
          </div>

          <!-- Статистические карточки -->
          <div class="grid md:grid-cols-4 gap-6 mb-8">
            <div class="glass rounded-xl p-6 text-center">
              <div class="text-3xl font-bold text-yellow-400 mb-2">
                ${this.formatRubles(profile.user.balance)}
              </div>
              <div class="text-blue-200">Текущий баланс</div>
            </div>
            
            <div class="glass rounded-xl p-6 text-center">
              <div class="text-3xl font-bold text-green-400 mb-2">
                ${this.formatRubles(profile.user.total_earned)}
              </div>
              <div class="text-blue-200">Всего заработано</div>
            </div>
            
            <div class="glass rounded-xl p-6 text-center">
              <div class="text-3xl font-bold text-purple-400 mb-2">
                ${profile.stats.level}
              </div>
              <div class="text-blue-200">Уровень</div>
            </div>
            
            <div class="glass rounded-xl p-6 text-center">
              <div class="text-3xl font-bold text-pink-400 mb-2">
                ${profile.stats.ratings_count}
              </div>
              <div class="text-blue-200">Оценок</div>
            </div>
          </div>

          <!-- Главные действия -->
          <div class="grid md:grid-cols-2 gap-6 mb-8">
            <button onclick="app.showRandomMeme()" 
              class="glass rounded-2xl p-8 text-center hover-lift hover-glow transition-all group">
              <i class="fas fa-dice text-6xl text-yellow-400 mb-4 group-hover:animate-spin"></i>
              <h3 class="text-2xl font-bold text-white mb-2">Оценить мем</h3>
              <p class="text-blue-200">Получи случайный мем для оценки и заработай 1-8 рублей!</p>
              <div class="mt-4 text-yellow-400 font-semibold">
                <i class="fas fa-coins mr-1"></i>
                1₽ за оценку + 2₽ за комментарий + 5₽ за анализ
              </div>
            </button>
            
            <button onclick="app.showMemes()" 
              class="glass rounded-2xl p-8 text-center hover-lift hover-glow transition-all group">
              <i class="fas fa-images text-6xl text-purple-400 mb-4 group-hover:float-animation"></i>
              <h3 class="text-2xl font-bold text-white mb-2">Просмотр мемов</h3>
              <p class="text-blue-200">Изучи коллекцию мемов и выбери те, что тебе нравятся</p>
              <div class="mt-4 text-purple-400 font-semibold">
                <i class="fas fa-eye mr-1"></i>
                Просмотр и поиск
              </div>
            </button>
          </div>

          <!-- Дополнительные разделы -->
          <div class="grid md:grid-cols-3 gap-6">
            <button onclick="app.showProfile()" 
              class="glass rounded-xl p-6 text-center hover-lift transition-all">
              <i class="fas fa-user text-3xl text-blue-400 mb-3"></i>
              <h4 class="text-lg font-semibold text-white mb-1">Профиль</h4>
              <p class="text-blue-200 text-sm">Настройки и статистика</p>
            </button>
            
            <button onclick="app.showLeaderboard()" 
              class="glass rounded-xl p-6 text-center hover-lift transition-all">
              <i class="fas fa-trophy text-3xl text-yellow-400 mb-3"></i>
              <h4 class="text-lg font-semibold text-white mb-1">Рейтинг</h4>
              <p class="text-blue-200 text-sm">Лидерборд игроков</p>
            </button>
            
            <button onclick="app.showWithdraw()" 
              class="glass rounded-xl p-6 text-center hover-lift transition-all">
              <i class="fas fa-money-bill-wave text-3xl text-green-400 mb-3"></i>
              <h4 class="text-lg font-semibold text-white mb-1">Вывод средств</h4>
              <p class="text-blue-200 text-sm">Минимум 50₽</p>
            </button>
          </div>
        </div>
      `
    } catch (error) {
      console.error('Dashboard error:', error)
      this.showToast('Ошибка загрузки дашборда', 'error')
    } finally {
      this.hideLoading()
    }
  }

  async showRandomMeme() {
    this.showLoading()
    
    try {
      const response = await axios.get(`${this.API_BASE}/memes/random`)
      
      if (response.data.success && response.data.data.meme) {
        this.currentMeme = response.data.data.meme
        this.showMemeRating(this.currentMeme)
      } else {
        this.showToast('Нет доступных мемов для оценки! 😕', 'warning')
        this.showMemes()
      }
    } catch (error) {
      console.error('Random meme error:', error)
      this.showToast('Ошибка загрузки мема', 'error')
    } finally {
      this.hideLoading()
    }
  }

  showMemeRating(meme) {
    this.currentPage = 'rating'
    
    document.getElementById('app-container').innerHTML = `
      <div class="container mx-auto px-4 py-8 max-w-4xl">
        <div class="text-center mb-6">
          <button onclick="app.showDashboard()" class="text-blue-300 hover:text-blue-200 mb-4">
            <i class="fas fa-arrow-left mr-2"></i> Назад к панели
          </button>
          <h1 class="text-3xl font-bold text-white">
            <i class="fas fa-star text-yellow-400 mr-2"></i>
            Оцени мем и заработай!
          </h1>
        </div>

        <div class="glass rounded-2xl p-8">
          <!-- Мем -->
          <div class="text-center mb-8">
            <h2 class="text-2xl font-bold text-white mb-4">${meme.title}</h2>
            ${meme.description ? `<p class="text-blue-200 mb-4">${meme.description}</p>` : ''}
            
            <div class="bg-black/30 rounded-xl p-4 inline-block">
              <img src="${meme.image_url}" alt="${meme.title}" 
                class="max-w-full max-h-96 rounded-lg shadow-lg">
            </div>
            
            <div class="mt-4 text-sm text-blue-300">
              <i class="fas fa-user mr-1"></i>
              Загрузил: ${meme.uploaded_by_name || 'Неизвестен'}
              <i class="fas fa-tag ml-4 mr-1"></i>
              Категория: ${meme.category}
            </div>
          </div>

          <!-- Форма оценки -->
          <form id="rating-form" class="space-y-6">
            <!-- Рейтинг -->
            <div>
              <label class="block text-blue-200 text-lg font-medium mb-4 text-center">
                Оцени мем от 1 до 10 звезд
                <span class="text-yellow-400 ml-2">💰 +1₽</span>
              </label>
              <div class="flex justify-center space-x-2 mb-2" id="rating-stars">
                ${Array.from({length: 10}, (_, i) => `
                  <i class="fas fa-star rating-star text-gray-400 text-2xl" 
                     data-rating="${i + 1}" 
                     onclick="app.setRating(${i + 1})"></i>
                `).join('')}
              </div>
              <div class="text-center text-white text-lg" id="rating-display">
                Выберите оценку
              </div>
            </div>

            <!-- Комментарий -->
            <div>
              <label class="block text-blue-200 text-sm font-medium mb-2">
                Комментарий (необязательно)
                <span class="text-green-400 ml-2">💰 +2₽ за 50+ символов</span>
              </label>
              <textarea id="rating-comment" rows="3"
                class="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-gray-300 focus:outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400/50"
                placeholder="Что думаешь об этом меме? (минимум 50 символов для получения награды)"></textarea>
              <div class="text-right text-sm text-blue-300 mt-1">
                <span id="comment-counter">0</span> символов
              </div>
            </div>

            <!-- Анализ -->
            <div>
              <label class="block text-blue-200 text-sm font-medium mb-2">
                Детальный анализ (необязательно)
                <span class="text-purple-400 ml-2">💰 +5₽ за 100+ символов</span>
              </label>
              <textarea id="rating-analysis" rows="4"
                class="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-gray-300 focus:outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400/50"
                placeholder="Подробный анализ: что делает этот мем смешным или не очень? Какие мемные форматы использованы? (минимум 100 символов для получения награды)"></textarea>
              <div class="text-right text-sm text-blue-300 mt-1">
                <span id="analysis-counter">0</span> символов
              </div>
            </div>

            <!-- Предполагаемая награда -->
            <div class="bg-gradient-to-r from-yellow-500/20 to-green-500/20 rounded-xl p-4 border border-yellow-400/30">
              <div class="text-center">
                <div class="text-yellow-400 text-lg font-medium mb-2">
                  <i class="fas fa-coins mr-2"></i>
                  Предполагаемая награда
                </div>
                <div class="text-white text-2xl font-bold" id="estimated-reward">1₽</div>
                <div class="text-blue-200 text-sm mt-1" id="reward-breakdown">
                  1₽ за оценку
                </div>
              </div>
            </div>

            <button type="submit" id="submit-rating-btn" disabled
              class="w-full bg-gradient-to-r from-yellow-400 to-orange-500 hover:from-yellow-500 hover:to-orange-600 disabled:from-gray-600 disabled:to-gray-700 text-black disabled:text-gray-400 font-semibold py-4 px-6 rounded-lg transition-all transform hover:scale-105 disabled:hover:scale-100 disabled:cursor-not-allowed">
              <i class="fas fa-paper-plane mr-2"></i>
              Отправить оценку и получить награду!
            </button>
          </form>
        </div>
      </div>
    `

    // Настраиваем обработчики
    this.setupRatingForm()
  }

  setupRatingForm() {
    let currentRating = 0
    
    // Счетчики символов
    const commentTextarea = document.getElementById('rating-comment')
    const analysisTextarea = document.getElementById('rating-analysis')
    const commentCounter = document.getElementById('comment-counter')
    const analysisCounter = document.getElementById('analysis-counter')
    
    commentTextarea.addEventListener('input', () => {
      commentCounter.textContent = commentTextarea.value.length
      this.updateEstimatedReward()
    })
    
    analysisTextarea.addEventListener('input', () => {
      analysisCounter.textContent = analysisTextarea.value.length
      this.updateEstimatedReward()
    })

    // Обработчик формы
    document.getElementById('rating-form').addEventListener('submit', async (e) => {
      e.preventDefault()
      
      if (currentRating === 0) {
        this.showToast('Выберите оценку от 1 до 10', 'error')
        return
      }
      
      await this.submitRating()
    })
  }

  setRating(rating) {
    // Обновляем звезды
    const stars = document.querySelectorAll('.rating-star')
    stars.forEach((star, index) => {
      if (index < rating) {
        star.classList.remove('text-gray-400')
        star.classList.add('text-yellow-400', 'filled')
      } else {
        star.classList.remove('text-yellow-400', 'filled')
        star.classList.add('text-gray-400')
      }
    })
    
    // Обновляем отображение
    document.getElementById('rating-display').textContent = `Оценка: ${rating}/10`
    document.getElementById('submit-rating-btn').disabled = false
    
    // Сохраняем рейтинг
    window.currentRating = rating
    
    this.updateEstimatedReward()
  }

  updateEstimatedReward() {
    let reward = 100 // 1₽ за оценку
    let breakdown = ['1₽ за оценку']
    
    const comment = document.getElementById('rating-comment').value
    const analysis = document.getElementById('rating-analysis').value
    
    if (comment.length >= 50) {
      reward += 200 // +2₽ за комментарий
      breakdown.push('2₽ за комментарий (50+ символов)')
    }
    
    if (analysis.length >= 100) {
      reward += 500 // +5₽ за анализ
      breakdown.push('5₽ за анализ (100+ символов)')
    }
    
    const rubles = reward / 100
    document.getElementById('estimated-reward').textContent = `${rubles}₽`
    document.getElementById('reward-breakdown').textContent = breakdown.join(' + ')
  }

  async submitRating() {
    const rating = window.currentRating
    const comment = document.getElementById('rating-comment').value.trim()
    const analysis = document.getElementById('rating-analysis').value.trim()
    
    this.showLoading()
    
    try {
      const response = await axios.post(`${this.API_BASE}/memes/${this.currentMeme.id}/rate`, {
        rating,
        comment: comment || undefined,
        analysis: analysis || undefined
      })
      
      if (response.data.success) {
        const data = response.data.data
        const rubles = data.reward / 100
        
        let message = `Отлично! Вы заработали ${rubles}₽ 🎉`
        if (data.leveledUp) {
          message += ' И повысили уровень! 🚀'
        }
        
        this.showToast(message, 'success')
        
        // Обновляем данные пользователя
        await this.checkAuth()
        
        // Показываем следующий мем или возвращаемся к дашборду
        setTimeout(() => {
          this.showRandomMeme()
        }, 2000)
        
      } else {
        this.showToast(response.data.error || 'Ошибка при отправке оценки', 'error')
      }
    } catch (error) {
      console.error('Submit rating error:', error)
      const message = error.response?.data?.error || 'Ошибка при отправке оценки'
      this.showToast(message, 'error')
    } finally {
      this.hideLoading()
    }
  }

  showMemes() {
    this.currentPage = 'memes'
    this.showToast('Функция просмотра мемов в разработке 🚧', 'info')
  }

  showProfile() {
    this.currentPage = 'profile'
    this.showToast('Функция профиля в разработке 🚧', 'info')
  }

  showLeaderboard() {
    this.currentPage = 'leaderboard'
    this.showToast('Функция рейтинга в разработке 🚧', 'info')
  }

  showWithdraw() {
    this.currentPage = 'withdraw'
    this.showToast('Функция вывода средств в разработке 🚧', 'info')
  }

  showAdmin() {
    this.currentPage = 'admin'
    this.showToast('Админ-панель в разработке 🚧', 'info')
  }

  showDemo() {
    this.showToast('Демо-режим в разработке! Зарегистрируйтесь для полного функционала 🚀', 'info')
  }

  logout() {
    this.token = null
    this.currentUser = null
    localStorage.removeItem('memelab_token')
    this.updateNavigation()
    
    // Перезагружаем страницу для сброса состояния
    window.location.reload()
  }
}

// Инициализация приложения при загрузке страницы
document.addEventListener('DOMContentLoaded', () => {
  window.app = new MemeLab()
})

console.log('🎭 MemeLab Frontend загружен!')