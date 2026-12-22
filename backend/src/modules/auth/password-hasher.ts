import { Injectable } from '@nestjs/common';
import { compare, hash } from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { authConfig } from '../../config/auth-config';

@Injectable()
export class PasswordHasher {
  private readonly rounds = authConfig().bcryptRounds;
  private decoy?: Promise<string>;

  hash(password: string): Promise<string> {
    return hash(password, this.rounds);
  }

  /**
   * Sem conta, compara com um hash qualquer: o tempo da resposta não diz se o
   * e-mail existe.
   */
  async matches(
    password: string,
    stored: string | undefined,
  ): Promise<boolean> {
    this.decoy ??= this.hash(randomUUID());
    const matches = await compare(password, stored ?? (await this.decoy));
    return stored !== undefined && matches;
  }
}
