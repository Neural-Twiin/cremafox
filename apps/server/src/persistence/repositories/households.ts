import type { Household, Login } from '@crema/domain'
import { households, logins } from '../schema'
import type { Db } from '../open'

export function createHousehold(db: Db, household: Household, login: Login) {
  db.insert(households).values(household).run()
  db.insert(logins).values(login).run()
}
