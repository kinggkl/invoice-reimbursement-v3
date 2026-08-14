import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  AuthorizationSDK,
  type ListMembersResponse,
  type UserSimpleDTO,
} from '@lark-apaas/fullstack-nestjs-core';
import {
  APP_ROLES,
  type ApproverListResponse,
  type ApproverMember,
} from '@shared/api.interface';

@Injectable()
export class ApproversService {
  private readonly logger = new Logger(ApproversService.name);

  constructor(private readonly authzSDK: AuthorizationSDK) {}

  async list(): Promise<ApproverListResponse> {
    const items: ApproverMember[] = [];
    let page: number = 1;
    try {
      let hasMore: boolean = true;
      while (hasMore) {
        const response: ListMembersResponse = await this.authzSDK.members.list(
          APP_ROLES.approver,
          { type: 'User', page, pageSize: 100 },
        );
        const userList: UserSimpleDTO[] = response.members.userList ?? [];
        for (const user of userList) {
          const userId: string = user.userID ?? user.miaodaUserID ?? '';
          if (userId.length === 0) {
            continue;
          }
          const name: string = user.name?.zh_cn ?? user.name?.en_us ?? userId;
          const member: ApproverMember = {
            userId,
            name,
            avatar: user.avatar,
            email: user.email,
          };
          items.push(member);
        }
        hasMore = response.hasMore;
        page += 1;
      }
      return { items };
    } catch (error: unknown) {
      const message: string =
        error instanceof Error ? error.message : '未知鉴权服务错误';
      this.logger.error(
        error instanceof Error && error.stack !== undefined
          ? error.stack
          : message,
      );
      throw new BadRequestException(
        `无法读取审批人角色成员，请检查角色服务配置：${message}`,
      );
    }
  }
}
