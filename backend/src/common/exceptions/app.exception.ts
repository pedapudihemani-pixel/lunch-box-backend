import { HttpException, HttpStatus } from '@nestjs/common';

export class AppException extends HttpException {
  constructor(
    message: string,
    errorCode: string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
  ) {
    super({ success: false, message, errorCode }, status);
  }

  static notFound(message: string, errorCode = 'NOT_FOUND') {
    return new AppException(message, errorCode, HttpStatus.NOT_FOUND);
  }

  static forbidden(message: string, errorCode = 'FORBIDDEN') {
    return new AppException(message, errorCode, HttpStatus.FORBIDDEN);
  }

  static conflict(message: string, errorCode = 'CONFLICT') {
    return new AppException(message, errorCode, HttpStatus.CONFLICT);
  }

  static unauthorized(message: string, errorCode = 'UNAUTHORIZED') {
    return new AppException(message, errorCode, HttpStatus.UNAUTHORIZED);
  }
}
