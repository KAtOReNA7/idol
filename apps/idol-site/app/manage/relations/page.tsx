'use client';
import {RelationBatch} from './relation-batch';
import '../manage.css';

export default function Relations(){
 return <RelationBatch endpoint="/api/manage/relations" batch="reviewed-five-relations-20261018"
  count={5} countText="五" description="仅限已确认的 Touch 三位成员和 SWICY 两位成员。新记录不填写评分、备注或照片。"/>;
}
