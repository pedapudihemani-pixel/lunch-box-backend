export function ok<T>(data: T, message = 'Operation successful') {
  return { success: true, message, data };
}

export function okMessage(message: string) {
  return { success: true, message };
}
