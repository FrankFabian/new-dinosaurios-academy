from django.db import migrations, models
import django.db.models.deletion


def backfill_price_rule_disciplines(apps, schema_editor):
    Discipline = apps.get_model("academics", "Discipline")
    Enrollment = apps.get_model("enrollments", "Enrollment")
    PriceRule = apps.get_model("enrollments", "PriceRule")
    fallback_discipline = Discipline.objects.order_by("sort_order", "slug", "id").first()

    for price_rule in PriceRule.objects.filter(discipline__isnull=True):
        enrollment = (
            Enrollment.objects.filter(price_rule=price_rule)
            .select_related("class_group__discipline")
            .order_by("id")
            .first()
        )
        discipline = enrollment.class_group.discipline if enrollment is not None else fallback_discipline

        if discipline is not None:
            price_rule.discipline = discipline
            price_rule.save(update_fields=["discipline"])


class Migration(migrations.Migration):

    dependencies = [
        ("academics", "0006_classgroup_classschedule"),
        ("enrollments", "0003_pricerule_weekly_frequency_remove_specific_scope"),
    ]

    operations = [
        migrations.AddField(
            model_name="pricerule",
            name="discipline",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="price_rules",
                to="academics.discipline",
            ),
        ),
        migrations.RunPython(backfill_price_rule_disciplines, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="pricerule",
            name="discipline",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.PROTECT,
                related_name="price_rules",
                to="academics.discipline",
            ),
        ),
    ]
