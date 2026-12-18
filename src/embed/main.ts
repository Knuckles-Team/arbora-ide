import './embed.css'
import { boot } from './boot'

const container = document.getElementById('ide')
if (container) void boot(window, container)
