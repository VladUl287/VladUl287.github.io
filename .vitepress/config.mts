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
      { text: 'Documentation', link: '/docs/quickstart' },
      { text: 'Behchmarks', link: '/docs/benchmarks' },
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
            { text: 'Responses & Events', link: '/docs/specialrouting' },
            { text: 'Pre/Post processors', link: '/docs/processors' },
            { text: 'Authorization', link: '/docs/authorization' },
            { text: 'Serialization', link: '/docs/serialization' },
            { text: 'Distributed Connections', link: '/docs/distributedconnection' },
            { text: 'JS Client', link: '/docs/client' },
          ],
        },
      ]
    },

    socialLinks: [
      { icon: 'github', link: 'https://github.com/VladUl287/WebSoket.Otp' }
    ]
  }
})
