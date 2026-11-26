import { defineConfig } from 'vitepress'

export default defineConfig({
  base: '/',
  title: "WebSocket.Otp",
  description: "A minimal WebSocket library for ASP.NET Core inspired by REPR principles.",

  head: [
    ['link', { rel: 'icon', href: '/icon.png' }]
  ],

  themeConfig: {
    logo: '/icon.png',

    nav: [
      { text: 'Docs', link: '/docs/quickstart' },
    ],

    sidebar: {
      '/docs': [
        {
          text: 'Getting started',
          items: [
            { text: 'Quick Start', link: '/docs/quickstart' },
          ],
        },
        {
          text: 'API',
          items: [
            { text: 'Configuration', link: '/docs/configuration' },
            { text: 'Endpoints', link: '/docs/endpoints' },
            { text: 'Connection Manager', link: '/docs/connectionmanager' },
            { text: 'Authorization', link: '/docs/authorization' },
            { text: 'Dependency Injection', link: '/docs/dependencyinjection' },
            { text: 'Serialization', link: '/docs/serialization' },
            { text: 'Distributed Connections', link: '/docs/distributedconnection' },
            { text: 'JavaScript Client', link: '/docs/client' },
            { text: 'Responses & Sending Events', link: '/docs/specialrouting' },
          ],
        },
      ]
    },

    socialLinks: [
      { icon: 'github', link: 'https://github.com/VladUl287/WebSoket.Otp' }
    ]
  }
})
