// PM2 конфигурация для MemeLab
module.exports = {
  apps: [
    {
      name: 'memelab',
      script: 'npx',
      args: 'wrangler pages dev dist --d1=memelab-production --local --ip 0.0.0.0 --port 3000',
      env: {
        NODE_ENV: 'development',
        PORT: 3000
      },
      watch: false,
      instances: 1,
      exec_mode: 'fork',
      log_file: './logs/memelab.log',
      out_file: './logs/memelab-out.log',
      error_file: './logs/memelab-error.log',
      time: true
    }
  ]
}