export async function request(path, options = {}) {
  const { body, ...rest } = options;
  const response = await fetch('/api' + path, {
    credentials: 'same-origin',
    ...rest,
    ...(body !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error || 'Something went wrong. Please try again.');
    error.status = response.status;
    throw error;
  }
  return data;
}
