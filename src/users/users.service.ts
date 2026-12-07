import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { User, SearchUserParams, UserDocument } from './schemas/user.schema';

// Поиск по частичному совпадению: экранируем служебные символы regex
// чтобы ввод вида «a.b*c» не сломал запрос и не превратился в инъекцию
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
  ) {}

  async create(data: Partial<User>): Promise<User> {
    const user = new this.userModel(data);
    return (await user.save()).toObject();
  }

  async findById(id: string): Promise<User> {
    // Некорректный ID — это ошибка клиента, а не сервера
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Некорректный ID пользователя');
    }
    const user = await this.userModel.findById(id).exec();
    if (!user) {
      throw new NotFoundException('Пользователь не найден');
    }
    return user.toObject();
  }

  async findByEmail(email: string): Promise<User | null> {
    const user = await this.userModel.findOne({ email }).exec();
    return user?.toObject() ?? null;
  }

  async findAll(params: SearchUserParams): Promise<User[]> {
    const conditions = this.toSearchConditions(params);
    return this.userModel
      .find(conditions)
      .skip(params.offset ?? 0)
      .limit(params.limit ?? 0)
      .exec()
      .then((docs) => docs.map((d) => d.toObject()));
  }

  private toSearchConditions(params: SearchUserParams): Record<string, unknown> {
    const conditions: Record<string, unknown> = {};
    if (params.email) {
      conditions.email = new RegExp(escapeRegExp(params.email), 'i');
    }
    if (params.name) {
      conditions.name = new RegExp(escapeRegExp(params.name), 'i');
    }
    if (params.contactPhone) {
      conditions.contactPhone = new RegExp(escapeRegExp(params.contactPhone), 'i');
    }
    return conditions;
  }
}
