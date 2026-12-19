import { createRouter, createWebHistory } from 'vue-router';
import Home from './views/Home.vue';
import Login from './views/Login.vue';
import Admin from './views/Admin.vue';

const routes = [
  { path: '/', name: 'home', component: Home },
  { path: '/login', name: 'login', component: Login },
  { path: '/admin', name: 'admin', component: Admin, meta: { requiresAuth: true } },
  { path: '/:pathMatch(.*)*', redirect: '/' }
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior() {
    return { top: 0 };
  }
});

router.beforeEach((to) => {
  if (to.meta.requiresAuth && !localStorage.getItem('navhub_token')) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }
  if (to.name === 'login' && localStorage.getItem('navhub_token')) {
    return { name: 'admin' };
  }
  return true;
});

export default router;
