'use client';
import {RelationBatch} from '../relation-batch';
import '../../manage.css';

export default function BilllieZapRelations(){
 return <RelationBatch endpoint="/api/manage/relations/billlie-zap" batch="reviewed-billlie-zap-seven-relations-20261018"
  count={7} countText="七" description="仅限已确认的 Billlie《ZAP》的七位成员。新记录不填写评分、备注或照片。"/>;
}
