const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

async function request(path, options = {}) {
  const token = localStorage.getItem('still-good-token')
  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  }

  let response
  try {
    response = await fetch(`${API_URL}${path}`, { ...options, headers })
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error('Não foi possível conectar à API. Inicie o backend com "npm run dev" na pasta raiz.')
    }
    throw error
  }
  if (response.status === 204) return null

  const body = await response.text()
  let data
  try {
    data = body ? JSON.parse(body) : null
  } catch {
    data = null
  }
  if (!response.ok) {
    throw new Error(data?.error || `A API retornou um erro (HTTP ${response.status}).`)
  }
  if (!data) {
    throw new Error('A API retornou uma resposta inválida.')
  }
  return data
}

export const backend = {
  login: (email, password) => request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  }),
  register: (payload) => request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  }),
  getProfile: (userId) => request(`/api/users/${encodeURIComponent(userId)}`),
  getFoods: (userId) => request(`/api/users/${encodeURIComponent(userId)}/foods`),
  createFood: (userId, food) => request(`/api/users/${encodeURIComponent(userId)}/foods`, {
    method: 'POST',
    body: JSON.stringify(food),
  }),
  updateFood: (userId, foodId, food) =>
    request(`/api/users/${encodeURIComponent(userId)}/foods/${encodeURIComponent(foodId)}`, {
      method: 'PUT',
      body: JSON.stringify(food),
    }),
  removeFood: (userId, foodId) =>
    request(`/api/users/${encodeURIComponent(userId)}/foods/${encodeURIComponent(foodId)}`, {
      method: 'DELETE',
    }),
}
