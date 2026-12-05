import Alpine from 'alpinejs'

Alpine.data('alert', function () {
  return {
    isVisible: false,
    dismiss() {
      this.isVisible = false
    },
    init() {
      setTimeout(() => {
        this.isVisible = true
      }, 80)
      setTimeout(() => {
        this.dismiss()
      }, 5000)
    },
  }
})

Alpine.data('themeToggle', function () {
  return {
    theme: 'light',
    init() {
      this.theme = this.$el.dataset.initialTheme || 'light'
    },
    toggle() {
      const next = this.theme === 'dark' ? 'light' : 'dark'
      this.theme = next
      document.documentElement.setAttribute('data-theme', next)
      document.cookie = `app_theme=${next}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`
    },
  }
})

Alpine.data('localDeadline', function () {
  return {
    formatted: '',
    init() {
      const deadline = new Date(this.$el.dataset.deadline)
      if (Number.isNaN(deadline.getTime())) return

      this.formatted = `Tenggat ${new Intl.DateTimeFormat('id-ID', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(deadline)}`
    },
  }
})

Alpine.data('deadlineForms', function () {
  const formatLocalInput = (date) => {
    const pad = (value) => String(value).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
      date.getHours()
    )}:${pad(date.getMinutes())}`
  }

  return {
    init() {
      this.$root.querySelectorAll('[data-timezone-offset]').forEach((input) => {
        input.value = String(new Date().getTimezoneOffset())
      })

      this.$root.querySelectorAll('[data-deadline-form]').forEach((form) => {
        form.addEventListener('submit', () => {
          const offset = form.querySelector('[data-timezone-offset]')
          if (offset) offset.value = String(new Date().getTimezoneOffset())
        })
      })

      this.$root.querySelectorAll('[data-deadline-input]').forEach((input) => {
        const deadline = new Date(input.dataset.deadlineUtc)
        if (!Number.isNaN(deadline.getTime())) {
          input.value = formatLocalInput(deadline)
        }
      })
    },
  }
})

Alpine.data('deadlineNotifications', function () {
  return {
    async enable() {
      if (!('Notification' in window)) {
        window.alert('Browser ini belum mendukung notifikasi.')
        return
      }

      const permission = await Notification.requestPermission()
      if (permission !== 'granted') return

      this.$root.querySelectorAll('[data-deadline-reminder]').forEach((reminder) => {
        const due = new Date(reminder.dataset.due)
        new Notification('Tenggat tugas sudah dekat', {
          body: `${reminder.dataset.title} — ${new Intl.DateTimeFormat('id-ID', {
            dateStyle: 'medium',
            timeStyle: 'short',
          }).format(due)}`,
          tag: `task-deadline-${reminder.dataset.title}`,
        })
      })
    },
  }
})

Alpine.start()
