from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("enrollments", "0002_scholarship"),
    ]

    operations = [
        migrations.AddField(
            model_name="pricerule",
            name="weekly_frequency",
            field=models.PositiveSmallIntegerField(default=1),
            preserve_default=False,
        ),
        migrations.RemoveField(
            model_name="pricerule",
            name="class_group",
        ),
        migrations.RemoveField(
            model_name="pricerule",
            name="discipline",
        ),
    ]
