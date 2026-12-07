import { Injectable } from '@nestjs/common';
import { PassportSerializer } from '@nestjs/passport';
import { UsersService } from '../users/users.service';
import { User } from '../users/schemas/user.schema';

@Injectable()
export class SessionSerializer extends PassportSerializer {
  constructor(private readonly usersService: UsersService) {
    super();
  }

  // В сессию кладём только _id, полный профиль достаём из Mongo на каждый запрос
  serializeUser(user: User, done: (err: unknown, id: string) => void) {
    done(null, String(user._id));
  }

  deserializeUser(id: string, done: (err: unknown, user?: User | null) => void) {
    this.usersService.findById(id)
      .then((user) => done(null, user ?? null))
      .catch(() => done(null, null));
  }
}
