import '@fontsource/manrope/600.css'
import '@fontsource/manrope/800.css'
import '@fontsource/oswald/600.css'
import './preview.css'
import wordmark from '../src/assets/klan-wordmark.jpg'
import { icon } from '@fortawesome/fontawesome-svg-core'
import {
  faArrowRight, faBars, faBell, faCheck, faChevronRight, faCompass, faFire,
  faListCheck, faLocationDot, faMountain, faPersonRunning, faPlus, faUsers,
} from '@fortawesome/free-solid-svg-icons'

const icons = {
  ArrowRight: faArrowRight, Bars: faBars, Bell: faBell, Check: faCheck,
  ChevronRight: faChevronRight, Compass: faCompass, Fire: faFire, ListCheck: faListCheck,
  LocationDot: faLocationDot, Mountain: faMountain, PersonRunning: faPersonRunning,
  Plus: faPlus, Users: faUsers,
}
const symbol = name => icon(icons[name]).html[0]
document.querySelectorAll('[data-icon]').forEach(node => {
  node.outerHTML = symbol(node.dataset.icon)
})
const navigation = [['Compass','Главная'], ['Fire','Вызовы'], ['ListCheck','Чек-лист'], ['Users','Люди'], ['Bars','Ещё']]
for (const header of document.querySelectorAll('header')) {
  header.innerHTML = `<img alt="Клан" src="${wordmark}">${symbol('Bell')}<b class="avatar">МС</b>`
}
for (const footer of document.querySelectorAll('footer')) {
  footer.innerHTML = navigation.map(([name, label]) => `<div>${symbol(name)}${label}</div>`).join('')
}
for (const tasks of document.querySelectorAll('.tasks')) {
  tasks.innerHTML = [['Подтягивания','25 раз'], ['Холодный душ','Готово'], ['Чтение','45 мин']].map(([title,value], index) =>
    `<div class="task"><i>${index < 2 ? symbol('Check') : ''}</i>${title}<span>${value}</span></div>`).join('')
}
document.querySelector('.week').innerHTML = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map((day, i) =>
  `<div>${day}<b>${7+i}</b></div>`).join('')
document.querySelector('.event').innerHTML = `<div class="date"><b>12</b>дек</div>
  <div><b>Утренний забег</b><p>08:00 · Парк Горького</p></div>${symbol('ChevronRight')}`
document.querySelector('.people').innerHTML = ['Кирилл','Илья','Максим','Олег','Все'].map((name,i) =>
  `<div><div class="portrait">${i === 4 ? symbol('Users') : ''}</div>${name}</div>`).join('')

const tabs = document.querySelectorAll('.switch button')
function select(index) {
  tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(index === i)))
  document.querySelectorAll('article').forEach((view, i) => view.classList.toggle('selected', index === i))
}
tabs.forEach((tab, index) => tab.onclick = () => select(index))
select(0)
