import { Field, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class Seaport {
  @Field()
  id: string;

  @Field()
  portName: string;

  @Field()
  locode: string;

  @Field()
  latitude: number;

  @Field()
  longitude: number;

  @Field({ nullable: true })
  timezone?: string;

  @Field({ nullable: true })
  countryIso?: string;
}