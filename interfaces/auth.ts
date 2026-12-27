export interface FormData {
  email?: string;
  password?: string;
  captcha?: string;
  username?: string;
  confirmPassword?: string;
  [key: string]: string | undefined;
}

export interface ValidationErrors {
  [key: string]: string;
}

export interface ValidatedInputProps {
  type: string;
  name: string;
  placeholder: string;
  icon?: React.ElementType;
  required?: boolean;
  maxLength?: number;
}

export interface LocalAuthPayload {
  email: string;
  password: string;
}

export interface User {
  id: number;
  email: string;
  username: string;
  is_staff: boolean;
  is_superuser: boolean;
  is_karat_admin?: boolean;
  can_use_karat_autopilot?: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}
