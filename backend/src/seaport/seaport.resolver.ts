import { Query, Resolver } from '@nestjs/graphql';
import { SeaportService } from './seaport.service';
import { Seaport } from './seaport.model';

@Resolver(() => Seaport)
export class SeaportResolver {
  constructor(private service: SeaportService) {}

  @Query(() => [Seaport])
  seaports() {
    return this.service.findAll();
  }
}